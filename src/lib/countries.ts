let dn: Intl.DisplayNames | null = null;
try { dn = new Intl.DisplayNames(['de'], { type: 'region' }); } catch { dn = null; }

export function countryName(code?: string): string {
  if (!code) return '';
  try { return dn?.of(code.toUpperCase()) ?? code; } catch { return code; }
}
export function flagEmoji(code?: string): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...code.toUpperCase().split('').map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
const ALL = 'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW'.split(' ');
export function countryOptions(): { code: string; name: string }[] {
  return ALL.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
/** Findet einen Ländercode aus Freitext („Belgien“, „Belgium“, „BE“). */
export function guessCountryCode(text: string): string | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  if (/^[a-z]{2}$/.test(t) && ALL.includes(t.toUpperCase())) return t.toUpperCase();
  let en: Intl.DisplayNames | null = null;
  try { en = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* */ }
  for (const c of ALL) {
    if (countryName(c).toLowerCase() === t || en?.of(c)?.toLowerCase() === t) return c;
  }
  return undefined;
}
