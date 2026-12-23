import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount } from '../lib/parseAmount.ts';
test('valores em texto da planilha', () => {
  for (const [input, expected] of [[10.5, 10.5], ['10,50', 10.5], ['R$ 1.234,56', 1234.56], ['1.234.567,89', 1234567.89], ['1,234.56', 1234.56], ['1.234', 1234], ['10.5', 10.5], ['-20,00', -20], ['1500', 1500]])
    assert.equal(parseAmount(input), expected, String(input));
  assert.ok(Number.isNaN(parseAmount('abc')));
});
