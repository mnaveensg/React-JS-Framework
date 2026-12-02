/** Locale-aware formatting. Dates come from the API in UTC ISO format and are shown in the viewer's time zone. */
export const formatDateTime = (value, locale) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
};

export const formatNumber = (value, locale) => new Intl.NumberFormat(locale).format(value);

export const getInitials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

/** Pretty-prints a JSON string from the audit log; falls back to the raw text if it is not valid JSON. */
export const prettyJson = (raw) => {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};
