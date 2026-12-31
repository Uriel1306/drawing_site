const time = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
const day = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric' });

const amount = new Intl.NumberFormat('en-US');

/** `₪1,600`. Show it inside `Ltr`, or use `Money`. */
export const formatIls = (ils: number): string => `₪${amount.format(ils)}`;

/** Israeli date and time of a unix second. */
export const formatTime = (seconds: number): string => time.format(seconds * 1000);
export const formatDay = (seconds: number): string => day.format(seconds * 1000);
