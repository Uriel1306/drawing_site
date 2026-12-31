import { apiErrorSchema, siteConfigSchema, type SiteConfig } from '@shira/shared';

const GENERIC_ERROR = 'Request failed';

export async function fetchSiteConfig(): Promise<SiteConfig> {
  // A network failure or a non-JSON body (platform error page) both end in the generic message.
  const response = await fetch('/api/config').catch(() => null);
  const body: unknown = await response?.json().catch(() => null);

  if (!response?.ok) {
    const parsed = apiErrorSchema.safeParse(body);
    throw new Error(parsed.success ? parsed.data.error.message : GENERIC_ERROR);
  }

  const config = siteConfigSchema.safeParse(body);
  if (!config.success) throw new Error(GENERIC_ERROR);
  return config.data;
}
