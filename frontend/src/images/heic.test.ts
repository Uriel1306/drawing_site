import { expect, it, vi } from 'vitest';
import { decodeHeic } from './heic';

vi.mock('heic-to/csp', () => {
  throw new Error('network');
});

it('tells a decoder that failed to load apart from a bad photo', async () => {
  await expect(decodeHeic(new Blob(['x']))).rejects.toMatchObject({ reason: 'DECODER_LOAD_FAILED' });
});
