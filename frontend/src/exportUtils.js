const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ENTITIES[c]);

const escapeValue = (value) => {
  if (Array.isArray(value)) return value.map(escapeValue);
  return typeof value === 'string' ? escapeHtml(value) : value;
};

/** A copy of the record whose text is safe to place in a printed HTML page. */
export const escapeRecord = (record) => Object.fromEntries(
  Object.entries(record).map(([key, value]) => [key, escapeValue(value)]),
);

/** Quotes a CSV cell and stops spreadsheet programs from running it as a formula. */
export function csvCell(value) {
  const text = String(value ?? '');
  const isFormula = /^[=+\-@\t\r]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text);
  return `"${(isFormula ? `'${text}` : text).replace(/"/g, '""')}"`;
}
