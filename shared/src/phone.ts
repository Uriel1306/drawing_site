/** Spaces, dashes, dots, brackets, and the invisible direction marks that come along when a number is copied. */
const SEPARATORS = /[\s\-–.()\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const MOBILE = /^(?:0|(?:\+|00)?9720?)(5\d{8})$/;

/** The one stored form of an Israeli mobile number, `+9725XXXXXXXX`, or null if it is not one. */
export function normalizeIsraeliMobile(input: string): string | null {
  const match = MOBILE.exec(input.replace(SEPARATORS, ''));
  return match ? `+972${match[1]}` : null;
}

/** For `wa.me` links, which take digits only. Expects the stored form. */
export const toWhatsAppNumber = (phone: string): string => phone.replace('+', '');

/** For display: `052-123-4567`. Expects the stored form. */
export const formatIsraeliMobile = (phone: string): string => phone.replace(/^\+972(\d{2})(\d{3})(\d{4})$/, '0$1-$2-$3');
