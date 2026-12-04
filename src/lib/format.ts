const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

/**
 * One number style everywhere: typographic minus (−) instead of the hyphen, and no "−0":
 * a value that rounds to zero is shown as plain 0.
 */
function signed(nf: Intl.NumberFormat, v: number): string {
  const s = nf.format(v);
  if (/^-0(,0)?$/.test(s)) return s.slice(1);
  return s.replace('-', '−');
}

export const fmt1 = (v: number | null | undefined) => (v == null ? '–' : signed(nf1, v));
export const fmt0 = (v: number | null | undefined) => (v == null ? '–' : signed(nf0, v));
export const temp = (v: number | null | undefined) => (v == null ? '–' : `${signed(nf1, v)} °C`);
export const pct = (v: number | null | undefined) => (v == null ? '–' : `${signed(nf0, v * 100)} %`);
export const mm = (v: number | null | undefined) => (v == null ? '–' : `${signed(nf1, v)} mm`);
