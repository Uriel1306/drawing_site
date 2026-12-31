import { siteConfigSchema, type SiteConfig } from '@shira/shared';
import { HttpError } from '../errors';

interface SiteConfigRow {
  sizes_json: string;
  frames_json: string;
  extra_figure_fee_ils: number;
  max_figures_per_image: number;
  business_phone: string;
  business_email: string;
  whatsapp_url: string;
  turnaround_text: string;
  pickup_location: string;
  updated_at: number;
}

function unavailable(cause: unknown): HttpError {
  console.error('site_config unavailable:', cause);
  return new HttpError(500, 'CONFIG_UNAVAILABLE', 'Configuration unavailable');
}

export async function readSiteConfig(db: D1Database): Promise<SiteConfig> {
  const row = await db.prepare('SELECT * FROM site_config WHERE id = 1').first<SiteConfigRow>();
  if (!row) throw unavailable('row id=1 is missing');

  try {
    return siteConfigSchema.parse({
      pricing: {
        sizes: JSON.parse(row.sizes_json),
        frames: JSON.parse(row.frames_json),
        extraFigureFeeIls: row.extra_figure_fee_ils,
        maxFiguresPerImage: row.max_figures_per_image,
      },
      contact: {
        phone: row.business_phone,
        email: row.business_email,
        whatsappUrl: row.whatsapp_url,
        turnaroundText: row.turnaround_text,
      },
      pickupLocation: row.pickup_location,
      updatedAt: row.updated_at,
    });
  } catch (error) {
    throw unavailable(error);
  }
}
