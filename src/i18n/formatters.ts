export function formatLocaleNumber(value: number, lang: string, options?: Intl.NumberFormatOptions): string {
  const locale = lang === 'km' ? 'km-KH' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return value.toLocaleString('en-US', options);
  }
}

export function formatLocaleDate(dateInput: string | Date, lang: string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const locale = lang === 'km' ? 'km-KH' : 'en-US';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
