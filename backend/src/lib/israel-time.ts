const format = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** `31.12.2026, 16:05`, whatever the time zone of the server. */
export const formatIsraelTime = (seconds: number): string => format.format(seconds * 1000).replaceAll('/', '.');
