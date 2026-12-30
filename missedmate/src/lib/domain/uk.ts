/** Normalise a phone number to E.164. UK national format is assumed when there is no country code. */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.replace(/\(0\)/g, "").replace(/[\s().-]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (s.startsWith("0")) s = "+44" + s.slice(1);
  if (s.startsWith("+440")) s = "+44" + s.slice(4);
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return null;
  if (s.startsWith("+44") && !/^\+44\d{9,10}$/.test(s)) return null;
  return s;
}

/** Only UK mobiles are texted automatically: landlines cannot receive SMS and overseas numbers invite SMS fraud. */
export const isUkMobile = (e164: string) => /^\+447[1-57-9]\d{8}$/.test(e164) || /^\+447624\d{6}$/.test(e164);

/** Numbers we are willing to forward calls to (no premium, personal or overseas numbers). */
export const isDialable = (e164: string) => /^\+44(1|2|3)\d{8,9}$/.test(e164) || isUkMobile(e164);

export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "Withheld number";
  if (!e164.startsWith("+44")) return e164;
  const n = "0" + e164.slice(3);
  if (n.startsWith("02")) return `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}`;
  return `${n.slice(0, 5)} ${n.slice(5)}`;
}

export function normalizePostcode(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.toUpperCase().replace(/\s+/g, "");
  const m = s.match(/^([A-Z]{1,2}\d[A-Z\d]?)(\d[A-Z]{2})$/);
  return m ? `${m[1]} ${m[2]}` : null;
}

export const formatGBP = (pence: number | null | undefined) =>
  pence == null ? "—" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: pence % 100 ? 2 : 0 }).format(pence / 100);
