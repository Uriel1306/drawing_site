import {
  apiErrorSchema,
  galleryResponseSchema,
  orderResponseSchema,
  orderStatusSchema,
  siteConfigSchema,
  uploadResponseSchema,
  type ErrorCode,
  type GalleryItem,
  type OrderRequestInput,
  type OrderResponse,
  type OrderStatus,
  type SiteConfig,
  type UploadPurpose,
  type UploadResponse,
} from '@shira/shared';
import type { z } from 'zod';

/** A 20 MB photo on a slow mobile connection takes minutes. */
const UPLOAD_TIMEOUT_MS = 5 * 60_000;

/** `NETWORK` covers a lost connection and a timeout; everything else comes from the server. */
export class ApiRequestError extends Error {
  constructor(
    readonly code: ErrorCode | 'NETWORK',
    readonly retryAfterSeconds: number | null = null,
    options?: ErrorOptions,
    /** Keys such as `items.0` or `customer.phone`. */
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(code, options);
    this.name = 'ApiRequestError';
  }
}

/** Rejects with an `ApiRequestError` unless the answer is a success, or with the signal's reason when cancelled. */
export async function send(path: `/api/${string}`, init: RequestInit = {}): Promise<Response> {
  const { signal } = init;
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (cause) {
    signal?.throwIfAborted();
    throw new ApiRequestError('NETWORK', null, { cause });
  }
  if (response.ok) return response;

  // A platform error page is not JSON.
  const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
  signal?.throwIfAborted();
  const retryAfter = Number(response.headers.get('Retry-After'));
  const { code, fieldErrors } = parsed.success ? parsed.data.error : { code: 'INTERNAL' as const, fieldErrors: undefined };
  throw new ApiRequestError(code, retryAfter > 0 ? retryAfter : null, undefined, fieldErrors);
}

export async function request<T>(path: `/api/${string}`, schema: z.ZodType<T>, init: RequestInit = {}): Promise<T> {
  const response = await send(path, init);
  const body: unknown = await response.json().catch(() => null);
  init.signal?.throwIfAborted();
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiRequestError('INTERNAL', null, { cause: parsed.error });
  return parsed.data;
}

export const fetchSiteConfig = (): Promise<SiteConfig> => request('/api/config', siteConfigSchema);

export const fetchGallery = async (signal?: AbortSignal): Promise<GalleryItem[]> =>
  (await request('/api/gallery', galleryResponseSchema, signal ? { signal } : {})).items;

/** Safe to repeat: the server returns the same open order for the same request. */
export const createOrder = (order: OrderRequestInput): Promise<OrderResponse> =>
  request('/api/orders', orderResponseSchema, {
    method: 'POST',
    body: JSON.stringify(order),
    headers: { 'Content-Type': 'application/json' },
  });

export const fetchOrderStatus = (orderId: string, signal?: AbortSignal): Promise<OrderStatus> =>
  request(`/api/orders/${encodeURIComponent(orderId)}/status`, orderStatusSchema, signal ? { signal } : {});

/** Rejects with an `ApiRequestError`, or with the signal's reason when cancelled. */
export async function uploadFile(file: Blob, purpose: UploadPurpose, signal: AbortSignal): Promise<UploadResponse> {
  signal.throwIfAborted();
  const body = new FormData();
  body.set('purpose', purpose);
  body.set('file', file);

  // Not AbortSignal.any(): iPhones before iOS 17.4 lack it.
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(() => controller.abort(new ApiRequestError('NETWORK')), UPLOAD_TIMEOUT_MS);
  try {
    return await request('/api/uploads', uploadResponseSchema, { method: 'POST', body, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
