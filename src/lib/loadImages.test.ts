import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadImagesWithProgress, loadLogBitmaps } from './loadImages';

describe('loadImagesWithProgress & loadLogBitmaps', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reports 1 immediately for an empty URL list', async () => {
    const onProgress = vi.fn();
    const res = await loadImagesWithProgress([], onProgress);
    expect(res).toEqual([]);
    expect(onProgress).toHaveBeenCalledWith(1);
  });

  it('streams bytes monotonically with Content-Length and decodes ImageBitmap', async () => {
    const fakeBitmap = { close: vi.fn() } as unknown as ImageBitmap;
    vi.stubGlobal('createImageBitmap', vi.fn(async () => fakeBitmap));

    const chunk1 = new Uint8Array([1, 2, 3, 4]);
    const chunk2 = new Uint8Array([5, 6, 7, 8]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(chunk1);
            controller.enqueue(chunk2);
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { 'Content-Length': '8', 'Content-Type': 'image/webp' },
        });
      })
    );

    const progressValues: number[] = [];
    const res = await loadImagesWithProgress(['https://example.com/a.webp'], (p) =>
      progressValues.push(p)
    );
    expect(res).toEqual([fakeBitmap]);
    expect(progressValues.at(-1)).toBe(1);
    for (let i = 1; i < progressValues.length; i++) {
      expect(progressValues[i]).toBeGreaterThanOrEqual(progressValues[i - 1]);
    }
  });

  it('falls back to response.blob() when body stream is null and handles HTTP failures', async () => {
    const fakeBitmap = { close: vi.fn() } as unknown as ImageBitmap;
    vi.stubGlobal('createImageBitmap', vi.fn(async () => fakeBitmap));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('bare')) {
          return {
            ok: true,
            status: 200,
            headers: new Headers(),
            body: null,
            blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }),
          } as unknown as Response;
        }
        return { ok: false, status: 500, headers: new Headers() } as unknown as Response;
      })
    );

    const progress: number[] = [];
    const res = await loadLogBitmaps((p) => progress.push(p));
    expect(res.bare).toBe(fakeBitmap);
    expect(res.moss).toBeNull();
    expect(res.failed).toBe(true);
    expect(progress.at(-1)).toBe(1);
  });
});
