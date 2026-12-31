import {
  adminOrderSchema,
  adminSessionSchema,
  cleanupResponseSchema,
  emailResponseSchema,
  galleryResponseSchema,
  GALLERY_FILE_FIELDS,
  issuesResponseSchema,
  orderListSchema,
  siteConfigSchema,
  statusResponseSchema,
  summarySchema,
  type ConfigUpdateInput,
  type GalleryFileField,
  type Login,
  type MoveGalleryItem,
  type NewGalleryPair,
  type OrderEmail,
  type SetStatus,
} from '@shira/shared';
import { z } from 'zod';
import { request, send } from '../api';

export interface QueueFilters {
  q: string;
  /** `all` adds orders that were never paid. */
  view: 'active' | 'issues' | 'all';
}

const json = (method: 'POST' | 'PUT' | 'PATCH', body: object): RequestInit => ({
  method,
  body: JSON.stringify(body),
  headers: { 'Content-Type': 'application/json' },
});
const withSignal = (signal?: AbortSignal): RequestInit => (signal ? { signal } : {});

function query({ q, view }: QueueFilters, cursor?: string | null): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (view === 'all') params.set('include', 'pending,cancelled');
  else params.set('view', view);
  if (cursor) params.set('cursor', cursor);
  return `?${params}`;
}
const orderPath = (id: string) => `/api/admin/orders/${encodeURIComponent(id)}` as const;
const galleryPath = (id: string) => `/api/admin/gallery/${encodeURIComponent(id)}` as const;

export const fetchSession = () => request('/api/admin/session', adminSessionSchema);
export const login = (credentials: Login) => request('/api/admin/login', adminSessionSchema, json('POST', credentials));
export const logout = () => request('/api/admin/logout', adminSessionSchema, { method: 'POST' });

export const fetchSummary = (signal?: AbortSignal) => request('/api/admin/summary', summarySchema, withSignal(signal));
export const fetchOrders = (filters: QueueFilters, cursor: string | null, signal?: AbortSignal) =>
  request(`/api/admin/orders${query(filters, cursor)}`, orderListSchema, withSignal(signal));
export const fetchOrder = (id: string, signal?: AbortSignal) => request(orderPath(id), adminOrderSchema, withSignal(signal));
export const setStatus = (id: string, change: SetStatus) =>
  request(`${orderPath(id)}/status`, statusResponseSchema, json('PATCH', change));
export const resolveIssue = (id: string, ref: string, note: string) =>
  request(`${orderPath(id)}/issues/resolve`, issuesResponseSchema, json('POST', { ref, note }));
export const resendEmail = (id: string, { recipient, attempts }: OrderEmail) =>
  request(`${orderPath(id)}/emails/${recipient}/resend`, emailResponseSchema, json('POST', { expectedAttempts: attempts }));

export async function exportOrders(filters: QueueFilters): Promise<{ file: Blob; truncated: boolean }> {
  const response = await send(`/api/admin/orders/export.csv${query(filters)}`);
  return { file: await response.blob(), truncated: response.headers.has('X-Export-Truncated') };
}

export const fetchConfig = (signal?: AbortSignal) => request('/api/admin/config', siteConfigSchema, withSignal(signal));
export const saveConfig = (update: ConfigUpdateInput) => request('/api/admin/config', siteConfigSchema, json('PUT', update));
export const runCleanup = () => request('/api/admin/cleanup-orphans', cleanupResponseSchema, { method: 'POST' });

export function addPair(details: NewGalleryPair, files: Record<GalleryFileField, Blob>) {
  const body = new FormData();
  body.set('details', JSON.stringify(details));
  for (const field of GALLERY_FILE_FIELDS) body.set(field, files[field]);
  return request('/api/admin/gallery', z.object({ item: z.object({ id: z.string() }) }), { method: 'POST', body });
}
export const movePair = (id: string, move: MoveGalleryItem) =>
  request(`${galleryPath(id)}/move`, galleryResponseSchema, json('POST', move));
export const deletePair = (id: string) => request(galleryPath(id), galleryResponseSchema, { method: 'DELETE' });
