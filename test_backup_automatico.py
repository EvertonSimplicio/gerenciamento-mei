import datetime as dt
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from backup_automatico import snapshot, backup_job, retain, run, is_due

ZONE = dt.timezone(dt.timedelta(hours=-3))


class AutomaticBackupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source = self.root / 'source.sqlite3'
        with closing(sqlite3.connect(self.source)) as conn, conn:
            conn.execute('CREATE TABLE records(value INTEGER)')
            conn.execute('INSERT INTO records VALUES(1)')
        self.job = dict(id='app', source=str(self.source), destination=str(self.root / 'copies'))
        self.now = dt.datetime(2026, 11, 6, 12, 0, tzinfo=ZONE)

    def tearDown(self):
        self.temp.cleanup()

    def value(self, path):
        with closing(sqlite3.connect(path)) as conn:
            return conn.execute('SELECT SUM(value) FROM records').fetchone()[0]

    def test_online_snapshot_includes_committed_wal_and_keeps_source_unchanged(self):
        with closing(sqlite3.connect(self.source)) as conn, conn:
            conn.execute('PRAGMA journal_mode=WAL')
            conn.execute('INSERT INTO records VALUES(25)')
            conn.commit()
            self.assertTrue(Path(str(self.source) + '-wal').is_file())
            target = self.root / 'snapshot.sqlite3'
            self.assertEqual(len(snapshot(self.source, target)), 64)
            self.assertEqual(self.value(target), 26)
            self.assertEqual(conn.execute('PRAGMA journal_mode').fetchone()[0], 'wal')

    def test_daily_updates_atomically_and_monthly_preserves_first_snapshot(self):
        result = backup_job(self.job, self.now)
        self.assertEqual(self.value(result['daily']), 1)
        with closing(sqlite3.connect(self.source)) as conn, conn:
            conn.execute('INSERT INTO records VALUES(2)')
        updated = backup_job(self.job, self.now.replace(hour=22))
        self.assertEqual(self.value(updated['daily']), 3)
        self.assertEqual(self.value(updated['monthly']), 1)
        self.assertNotEqual(result['sha256'], updated['sha256'])

    def test_missing_source_does_not_create_empty_database(self):
        missing = self.root / 'missing.sqlite3'
        with self.assertRaises(FileNotFoundError):
            snapshot(missing, self.root / 'copy.sqlite3')
        self.assertFalse(missing.exists())

    def test_failed_verification_keeps_previous_backup(self):
        result = backup_job(self.job, self.now)
        before = Path(result['daily']).read_bytes()
        with patch('backup_automatico.verify', side_effect=RuntimeError('simulated corruption')):
            with self.assertRaises(RuntimeError):
                backup_job(self.job, self.now.replace(hour=22))
        self.assertEqual(Path(result['daily']).read_bytes(), before)
        self.assertFalse(list(Path(self.job['destination']).rglob('.partial-*')))

    def test_retention_only_removes_managed_files(self):
        folder = self.root / 'history'
        folder.mkdir()
        for day in range(1, 32):
            (folder / f'app-2026-10-{day:02d}.sqlite3').write_bytes(b'old copy')
        manual = folder / 'manual-important.sqlite3'
        manual.write_bytes(b'preserve')
        unrelated = folder / 'another-app-2020-01-01.sqlite3'
        unrelated.write_bytes(b'preserve')
        retain(folder, 'app', 'daily', 30)
        self.assertEqual(len(list(folder.glob('app-*.sqlite3'))), 30)
        self.assertFalse((folder / 'app-2026-10-01.sqlite3').exists())
        self.assertTrue(manual.exists())
        self.assertTrue(unrelated.exists())

    def test_missed_schedule_catches_up_and_night_run_still_runs(self):
        early = self.now.replace(hour=9)
        self.assertTrue(is_due({}, early))
        same_morning = dict(lastSuccess=early.isoformat())
        self.assertFalse(is_due(same_morning, early.replace(hour=10)))
        self.assertTrue(is_due(same_morning, early.replace(hour=22)))
        completed = dict(lastSuccess=early.replace(hour=22).isoformat())
        self.assertFalse(is_due(completed, (early + dt.timedelta(days=1)).replace(hour=8)))

    def test_one_failed_app_does_not_stop_the_other_and_retry_is_independent(self):
        missing = self.root / 'missing.sqlite3'
        config = dict(hour=22, dailyKeep=30, monthlyKeep=12, jobs=[dict(id='missing', source=str(missing), destination=str(self.root / 'missing-copies')), self.job])
        status = self.root / 'control' / 'status.json'
        with self.assertLogs(level='ERROR'):
            self.assertEqual(run(config, status, now=self.now), 1)
        state = json.loads(status.read_text())
        self.assertIsNone(state['app']['error'])
        self.assertIsNotNone(state['missing']['error'])
        previous = state['app']['lastSuccess']
        missing.write_bytes(self.source.read_bytes())
        self.assertEqual(run(config, status, now=self.now.replace(hour=13)), 0)
        state = json.loads(status.read_text())
        self.assertEqual(state['app']['lastSuccess'], previous)
        self.assertIsNone(state['missing']['error'])

    def test_corrupt_monthly_copy_is_replaced_with_verified_snapshot(self):
        result = backup_job(self.job, self.now)
        Path(result['monthly']).write_bytes(b'not a database')
        repaired = backup_job(self.job, self.now)
        self.assertEqual(self.value(repaired['monthly']), 1)


if __name__ == '__main__':
    unittest.main()
