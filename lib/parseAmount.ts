// Lê valores digitados como texto na planilha: "1.234,56", "R$ 10,50", "1,234.56", "1.234".
export function parseAmount(value: unknown): number {
  if (typeof value === 'number') return value;
  let text = String(value).replace(/[^\d.,-]/g, '');
  if (text.lastIndexOf(',') > text.lastIndexOf('.')) text = text.replace(/\./g, '').replace(',', '.');
  else if (text.includes(',')) text = text.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, ''); // ponto só como milhar
  return parseFloat(text);
}
