import { calculateItemTotal, configUpdateSchema, type ConfigUpdateInput, type SiteConfig } from '@shira/shared';

/** Everything as typed, by field. Sizes are `prices.<id>`, the same name the server uses in its errors. */
export type ConfigForm = Record<string, string>;

export interface ConfigField {
  name: string;
  label: string;
  hint: string;
  error: string;
  /** Lowest and highest value the server accepts; a test compares it with the schema. */
  range?: readonly [number, number];
}

const PRICE = [1, 100_000] as const;
const FEE = [0, 100_000] as const;
const FIGURES = [1, 20] as const;
const number = new Intl.NumberFormat('en-US');
const rangeText = ([min, max]: readonly [number, number]) => `בין ${number.format(min)} ל־${number.format(max)}`;

// Where each detail is shown, checked against the pages and mail templates that read it.
const DETAIL_FIELDS: ConfigField[] = [
  {
    name: 'phone',
    label: 'טלפון נייד',
    hint: 'מופיע בתחתית כל עמוד, בעמודי המידע ובמייל ללקוח.',
    error: 'כתבו מספר נייד ישראלי, למשל 052-1234567.',
  },
  {
    name: 'email',
    label: 'מייל',
    hint: 'מופיע באותם מקומות. לכאן גם מגיע המייל על כל הזמנה חדשה.',
    error: 'כתבו כתובת מייל תקינה.',
  },
  {
    name: 'turnaroundText',
    label: 'זמן הכנה',
    hint: 'מופיע בדף הבית, בשאלות הנפוצות, בהזמנה, בתשלום, בתקנון ובמייל ללקוח.',
    error: 'כתבו את זמן ההכנה, עד 100 תווים.',
  },
  {
    name: 'pickupLocation',
    label: 'מקום איסוף',
    hint: 'מופיע באותם מקומות, לכל מי שנכנס לאתר. אל תכתבו כתובת שלא תרצו לפרסם.',
    error: 'כתבו את מקום האיסוף, עד 200 תווים.',
  },
];

export const priceFields = (config: SiteConfig): ConfigField[] => [
  ...config.pricing.sizes.map(({ id, label }) => ({
    name: `prices.${id}`,
    label,
    hint: `${rangeText(PRICE)} ₪`,
    error: 'כתבו סכום שלם בשקלים, מ־1 עד 100,000.',
    range: PRICE,
  })),
  {
    name: 'extraFigureFeeIls',
    label: 'כל דמות נוספת',
    hint: `${rangeText(FEE)} ₪`,
    error: 'כתבו סכום שלם בשקלים, מ־0 עד 100,000.',
    range: FEE,
  },
  {
    name: 'maxFiguresPerImage',
    label: 'הכי הרבה דמויות בציור',
    hint: rangeText(FIGURES),
    error: 'כתבו מספר בין 1 ל־20.',
    range: FIGURES,
  },
];
export const detailFields = (): ConfigField[] => DETAIL_FIELDS;
const allFields = (config: SiteConfig) => [...priceFields(config), ...DETAIL_FIELDS];

export const toForm = ({ pricing, contact, pickupLocation }: SiteConfig): ConfigForm => ({
  ...Object.fromEntries(pricing.sizes.map(({ id, priceIls }) => [`prices.${id}`, String(priceIls)])),
  extraFigureFeeIls: String(pricing.extraFigureFeeIls),
  maxFiguresPerImage: String(pricing.maxFiguresPerImage),
  phone: contact.phone,
  email: contact.email,
  turnaroundText: contact.turnaroundText,
  pickupLocation,
});

/** Invisible direction marks, which come along with pasted Hebrew text. */
const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
/** What counts as the content of a field: never those marks, on either side of a comparison. */
const clean = (text = '') => text.replace(MARKS, '').trim();

export function listChanges(config: SiteConfig, form: ConfigForm) {
  const saved = toForm(config);
  return allFields(config).flatMap(({ name, label }) => {
    const [from, to] = [clean(saved[name]), clean(form[name])];
    return from === to ? [] : [{ field: name, label, from, to }];
  });
}

/** Digits only: `Number('')` is 0 and `Number('1e3')` is 1000, and neither is what was meant. */
const toNumber = (text?: string) => (/^\d+$/.test(clean(text)) ? Number(clean(text)) : Number.NaN);

/** What a customer would pay for the first size with one more figure, or null while the prices make no sense. */
export function pricePreview(config: SiteConfig, form: ConfigForm): { label: string; totalIls: number } | null {
  const size = config.pricing.sizes[0]!;
  const priceIls = toNumber(form[`prices.${size.id}`]);
  const extraFigureFeeIls = toNumber(form.extraFigureFeeIls);
  const maxFiguresPerImage = toNumber(form.maxFiguresPerImage);
  if (!(priceIls >= PRICE[0]) || Number.isNaN(extraFigureFeeIls) || !(maxFiguresPerImage >= 2)) return null;
  const pricing = { ...config.pricing, sizes: [{ ...size, priceIls }], extraFigureFeeIls, maxFiguresPerImage };
  return { label: size.label, totalIls: calculateItemTotal(pricing, { sizeId: size.id, figuresCount: 2 }) };
}

export function validateForm(form: ConfigForm, config: SiteConfig): { update: ConfigUpdateInput | null; errors: Record<string, string> } {
  const update: ConfigUpdateInput = {
    prices: Object.fromEntries(config.pricing.sizes.map(({ id }) => [id, toNumber(form[`prices.${id}`])])),
    extraFigureFeeIls: toNumber(form.extraFigureFeeIls),
    maxFiguresPerImage: toNumber(form.maxFiguresPerImage),
    phone: clean(form.phone),
    email: clean(form.email),
    turnaroundText: clean(form.turnaroundText),
    pickupLocation: clean(form.pickupLocation),
    expectedUpdatedAt: config.updatedAt,
  };
  const parsed = configUpdateSchema.safeParse(update);
  if (parsed.success) return { update, errors: {} };
  return { update: null, errors: messagesFor(parsed.error.issues.map((issue) => issue.path.join('.')), config) };
}

/** The message of each named field, for errors found here or by the server. */
export function messagesFor(names: string[], config: SiteConfig): Record<string, string> {
  const fields = new Map(allFields(config).map(({ name, error }) => [name, error]));
  return Object.fromEntries(names.flatMap((name) => (fields.has(name) ? [[name, fields.get(name)!]] : [])));
}
