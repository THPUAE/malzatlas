/** Prüft GTIN-8/12/13/14 inkl. Prüfziffer. */
export function isValidGtin(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  let sum = 0;
  digits.reverse().forEach((d, i) => { sum += d * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check;
}
/** Normalisiert auf GTIN-13, wenn möglich (UPC-A → führende 0). */
export function normalizeGtin(code: string): string {
  const c = code.replace(/\D/g, '');
  if (c.length === 12) return '0' + c;
  if (c.length === 14 && c.startsWith('0')) return c.slice(1);
  return c;
}
