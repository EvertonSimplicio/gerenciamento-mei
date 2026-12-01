"""Backup diário consistente do aplicativo, com retenção de cópias verificadas."""
import argparse
import datetime as dt
import hashlib
import json
import logging
import os
import re
import shutil
import sqlite3
import sys
import time
import uuid
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DEFAULT_CONFIG = ROOT / 'backups-config.json'


def verify(path):
    with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro&immutable=1', uri=True)) as conn:
        result = conn.execute('PRAGMA integrity_check(10)').fetchall()
    if result != [('ok',)]:
        raise RuntimeError('A cópia não passou na verificação de integridade SQLite.')


def digest(path):
    value = hashlib.sha256()
    with path.open('rb') as stream:
        for part in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(part)
    return value.hexdigest()


def atomic_json(path, data):
    temporary = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    try:
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def snapshot(source, destination):
    if not source.is_file():
        raise FileNotFoundError('O banco de origem não foi encontrado: ' + str(source))
    if source.resolve() == destination.resolve():
        raise ValueError('Origem e destino do backup devem ser diferentes.')
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name('.partial-' + uuid.uuid4().hex + '.sqlite3')
    started = time.monotonic()
    def progress(status, remaining, total):
        if time.monotonic() - started > 300:
            raise TimeoutError('O backup ultrapassou cinco minutos. A cópia anterior foi mantida.')
    try:
        with closing(sqlite3.connect(source.resolve().as_uri() + '?mode=ro', uri=True, timeout=10)) as original:
            with closing(sqlite3.connect(temporary, timeout=10)) as copy:
                original.backup(copy, pages=256, progress=progress, sleep=.1)
                copy.execute('PRAGMA journal_mode=DELETE')
        verify(temporary)
        os.replace(temporary, destination)
        return digest(destination)
    finally:
        for item in (temporary, Path(str(temporary) + '-wal'), Path(str(temporary) + '-shm')):
            item.unlink(missing_ok=True)


def retain(directory, prefix, period, count):
    pattern = re.compile(re.escape(prefix) + (r'-\d{4}-\d{2}-\d{2}\.sqlite3' if period == 'daily' else r'-\d{4}-\d{2}\.sqlite3'))
    folder = directory.resolve()
    candidates = sorted((p for p in directory.iterdir() if pattern.fullmatch(p.name) and not p.is_symlink() and p.is_file() and p.resolve().parent == folder), key=lambda p: p.name, reverse=True)
    for candidate in candidates[count:]:
        candidate.unlink()


def publish_file(source, destination):
    source, destination = Path(source).resolve(), Path(destination).resolve()
    if source == destination:
        raise ValueError('Origem e destino da cópia devem ser diferentes.')
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name('.partial-' + uuid.uuid4().hex)
    try:
        shutil.copy2(source, temporary)
        if digest(temporary) != digest(source):
            raise RuntimeError('A cópia não corresponde ao arquivo de origem.')
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def copy_project(source, destination):
    source, destination = Path(source).resolve(), Path(destination).resolve()
    if destination == source or destination.is_relative_to(source):
        raise ValueError('A cópia do projeto deve ficar fora da pasta em uso.')
    excluded = {'node_modules', '.git', '.data', '__pycache__', 'tmp'}
    for folder, directories, files in os.walk(source):
        directories[:] = [name for name in directories if name not in excluded]
        for name in files:
            original = Path(folder) / name
            target = destination / original.relative_to(source)
            if target.is_file() and digest(original) == digest(target):
                continue
            publish_file(original, target)


def backup_job(job, now, daily_keep=30, monthly_keep=12):
    if job.get('requiredDirectory') and not Path(job['requiredDirectory']).is_dir():
        raise FileNotFoundError('A pasta do iCloud não foi encontrada. Configure o iCloud para Windows.')
    source, target = Path(job['source']).resolve(), Path(job['destination']).resolve()
    if not re.fullmatch(r'[a-z0-9_-]{1,40}', job['id']):
        raise ValueError('Identificador de backup inválido.')
    if source == target or source.parent == target:
        raise ValueError('Use uma pasta de backups separada do banco.')
    daily = target / 'diarios' / f"{job['id']}-{now:%Y-%m-%d}.sqlite3"
    monthly = target / 'mensais' / f"{job['id']}-{now:%Y-%m}.sqlite3"
    checksum = snapshot(source, daily)
    monthly.parent.mkdir(parents=True, exist_ok=True)
    monthly_valid = False
    if monthly.is_file():
        try:
            verify(monthly)
            monthly_valid = True
        except (sqlite3.Error, RuntimeError):
            pass
    if not monthly_valid:
        temporary = monthly.with_name('.partial-' + uuid.uuid4().hex + '.sqlite3')
        try:
            shutil.copyfile(daily, temporary)
            if digest(temporary) != checksum:
                raise RuntimeError('A cópia mensal não corresponde ao backup verificado.')
            verify(temporary)
            os.replace(temporary, monthly)
        finally:
            temporary.unlink(missing_ok=True)
    if job.get('codeSource'):
        copy_project(job['codeSource'], job['codeDestination'])
    if job.get('latest'):
        publish_file(daily, job['latest'])
        verify(Path(job['latest']))
    # A retenção só é aplicada depois de ambas as cópias estarem verificadas.
    retain(daily.parent, job['id'], 'daily', daily_keep)
    retain(monthly.parent, job['id'], 'monthly', monthly_keep)
    return dict(lastSuccess=now.isoformat(), daily=str(daily), monthly=str(monthly), sha256=checksum, bytes=daily.stat().st_size, error=None)


def scheduled_slot(now, hour=22):
    slot = now.replace(hour=hour, minute=0, second=0, microsecond=0)
    return slot if now >= slot else slot - dt.timedelta(days=1)


def is_due(previous, now, hour=22):
    try:
        return dt.datetime.fromisoformat(previous['lastSuccess']) < scheduled_slot(now, hour)
    except (KeyError, TypeError, ValueError):
        return True


def run(config, status_path, now=None, force=False):
    now = now or dt.datetime.now().astimezone()
    status_path.parent.mkdir(parents=True, exist_ok=True)
    lock = (status_path.parent / 'backup.lock').open('a+b')
    try:
        if os.fstat(lock.fileno()).st_size == 0:
            lock.write(b'0'); lock.flush()
        lock.seek(0)
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        lock.close()
        return 0
    try:
        try:
            state = json.loads(status_path.read_text(encoding='utf-8'))
            if not isinstance(state, dict):
                state = {}
        except (OSError, ValueError):
            state = {}
        failures = 0
        for job in config['jobs']:
            previous = state.get(job['id'], {})
            if not isinstance(previous, dict):
                previous = {}
            if not force and not is_due(previous, now, config.get('hour', 22)):
                logging.info('%s: backup do período já concluído.', job['id'])
                continue
            try:
                result = backup_job(job, now, config.get('dailyKeep', 30), config.get('monthlyKeep', 12))
                state[job['id']] = result
                logging.info('%s: backup diário e mensal verificados (%s bytes).', job['id'], result['bytes'])
            except Exception as error:
                failures += 1
                state[job['id']] = {**previous, 'lastAttempt': now.isoformat(), 'error': str(error)}
                logging.exception('%s: backup não concluído; as cópias anteriores foram preservadas.', job['id'])
            atomic_json(status_path, state)
        return 1 if failures else 0
    finally:
        lock.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=DEFAULT_CONFIG)
    parser.add_argument('--force', action='store_true', help='Fazer uma cópia agora, mesmo se o período já foi concluído.')
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding='utf-8'))
    if not (1 <= config.get('dailyKeep', 30) <= 365 and 1 <= config.get('monthlyKeep', 12) <= 120 and 0 <= config.get('hour', 22) <= 23):
        raise ValueError('Configuração de retenção ou horário inválida.')
    # Caminhos do projeto acompanham sua pasta, mesmo após uma mudança de nome.
    for job in config['jobs']:
        for field in ('source', 'destination', 'latest', 'requiredDirectory', 'codeSource', 'codeDestination'):
            if field not in job:
                continue
            path = Path(os.path.expandvars(job[field]))
            if not path.is_absolute():
                path = (args.config.resolve().parent / path).resolve()
            job[field] = str(path)
    control = Path(config['controlDirectory'])
    if not control.is_absolute():
        control = args.config.resolve().parent / control
    control.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=control / 'backup.log', level=logging.INFO, encoding='utf-8', format='%(asctime)s %(levelname)s %(message)s')
    return run(config, control / 'status.json', force=args.force)


if __name__ == '__main__':
    sys.exit(main())
