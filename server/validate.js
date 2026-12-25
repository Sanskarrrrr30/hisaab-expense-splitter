export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const MAX_PAISE = 100_000_000; // Rs 10,00,000

export function text(value, label, max = 80) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) throw new HttpError(400, `Enter ${label}.`);
  if (clean.length > max) throw new HttpError(400, `Keep ${label} under ${max} characters.`);
  return clean;
}

export function id(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 2147483647) {
    throw new HttpError(404, 'Not found.');
  }
  return number;
}

export function paise(value) {
  if (!Number.isInteger(value) || value < 1) throw new HttpError(400, 'Enter an amount above ₹0.');
  if (value > MAX_PAISE) throw new HttpError(400, 'The largest amount allowed is ₹10,00,000.');
  return value;
}

export function date(value) {
  const ok = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = ok ? new Date(`${value}T00:00:00Z`) : null;
  // The second check rejects dates like 2026-02-31.
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'Pick a valid date.');
  }
  return value;
}
