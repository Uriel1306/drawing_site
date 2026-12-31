import { z } from 'zod';

const text = z.string().min(1);
const amount = z.number().int().nonnegative();

export const sizeSchema = z.object({
  id: text,
  label: text,
  dimensions: text,
  priceIls: amount,
});

export const pricingSchema = z.object({
  sizes: z.array(sizeSchema).min(1),
  frames: z.array(text).min(1),
  extraFigureFeeIls: amount,
  maxFiguresPerImage: z.number().int().min(1).max(20),
});

export const contactSchema = z.object({
  phone: text,
  email: z.email(),
  // https only, so an edited config can never carry a javascript: link.
  whatsappUrl: z.url({ protocol: /^https$/ }),
  turnaroundText: text,
});

export const siteConfigSchema = z.object({
  pricing: pricingSchema,
  contact: contactSchema,
  // Not inside `contact`: stored order snapshots contain that object, and older ones would stop matching.
  /** Orders are collected by the customer; there is no shipping (SPEC §1). */
  pickupLocation: text,
  updatedAt: z.number().int(),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type Pricing = z.infer<typeof pricingSchema>;
export type Size = z.infer<typeof sizeSchema>;
