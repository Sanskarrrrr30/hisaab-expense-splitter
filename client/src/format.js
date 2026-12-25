const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export const money = (paise) => rupees.format(paise / 100).replace('.00', '');

// "1,250.5" -> 125050. Works on text, because 0.1 + 0.2 is not exactly 0.3 in JavaScript.
export function toPaise(input) {
  const match = input.replaceAll(',', '').trim().match(/^(\d{0,7})(?:\.(\d{0,2}))?$/);
  if (!match || (!match[1] && !match[2])) return null;
  return Number(match[1] || 0) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export const toInput = (paise) => (paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100));

// Today's date where the user is, as YYYY-MM-DD.
export function today() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function dayLabel(date) {
  if (date === today()) return 'Today';
  const day = new Date(`${date}T00:00:00`);
  const sameYear = day.getFullYear() === new Date().getFullYear();
  return day.toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric',
  });
}

export function nameList(names) {
  if (names.length < 2) return names.join('');
  if (names.length > 4) return `${names.slice(0, 3).join(', ')} and ${names.length - 3} others`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
