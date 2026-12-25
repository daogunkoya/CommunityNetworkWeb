export function formatDateWithYear(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value.includes('T') || value.includes(' ') ? value.replace(' ', 'T') : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatGameWhen(startsAt?: string | null, relative?: string | null): string {
  const dated = formatDateWithYear(startsAt);
  if (dated && relative && relative !== dated) return `${dated} (${relative})`;
  return dated || relative || '';
}
