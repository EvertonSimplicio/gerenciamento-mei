process.env.TZ = 'America/Sao_Paulo';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalDate, toDateInput } from '../lib/dates.ts';

test('lançamento do dia 1º continua no dia, mês e ano certos no Brasil', () => {
  for (const [value, shown] of [['2026-12-01', '01/12/2026'], ['2026-01-01', '01/01/2026'], ['2026-12-31', '31/12/2026']]) {
    const date = parseLocalDate(value);
    assert.equal(date.toLocaleDateString('pt-BR'), shown);
    assert.equal(date.getMonth() + 1, Number(value.slice(5, 7)));
    assert.equal(date.getFullYear(), Number(value.slice(0, 4)));
    assert.equal(toDateInput(date), value);
  }
});

test('data de hoje à noite não pula para amanhã', () => {
  assert.equal(toDateInput(new Date('2026-12-02T01:30:00Z')), '2026-12-01');
});
