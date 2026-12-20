export interface LoadedLogBitmaps {
  bare: ImageBitmap | null;
  moss: ImageBitmap | null;
  failed: boolean;
}

export const LOG_BARE_URL = 'https://assets.uberdesigner.ai/easylog/log-bare.webp';
export const LOG_MOSS_URL = 'https://assets.uberdesigner.ai/easylog/log-moss.webp';

/**
 * Fetches multiple CORS-enabled images with ReadableStream byte-progress tracking
 * and decodes them into ImageBitmaps. Guarantees monotonic progress [0, 1].
 */
export async function loadImagesWithProgress(
  urls: readonly string[],
  onProgress: (progress: number) => void,
  signal?: AbortSignal
): Promise<(ImageBitmap | null)[]> {
  const count = urls.length;
  if (count === 0) {
    onProgress(1);
    return [];
  }

  const received = new Array<number>(count).fill(0);
  const totals = new Array<number>(count).fill(0);
  const doneFlags = new Array<boolean>(count).fill(false);
  let maxReported = 0;

  const emitProgress = () => {
    const allHaveTotals = totals.every((t) => t > 0);
    let raw: number;
    if (allHaveTotals) {
      const sumReceived = received.reduce((a, b) => a + b, 0);
      const sumTotal = totals.reduce((a, b) => a + b, 0);
      raw = sumTotal > 0 ? Math.min(1, sumReceived / sumTotal) : 0;
    } else {
      const doneCount = doneFlags.filter(Boolean).length;
      const partialKnown = totals.reduce((acc, total, idx) => {
        if (doneFlags[idx]) return acc + 1;
        if (total > 0) return acc + Math.min(0.95, received[idx] / total);
        return acc;
      }, 0);
      raw = Math.max(doneCount / count, partialKnown / count);
    }
    if (raw > maxReported) {
      maxReported = Math.min(1, raw);
      onProgress(maxReported);
    }
  };

  const fetchOne = async (url: string, idx: number): Promise<ImageBitmap | null> => {
    try {
      const response = await fetch(url, {
        mode: 'cors',
        credentials: 'omit',
        signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching ${url}`);
      }

      const contentLengthHeader = response.headers.get('Content-Length');
      const parsedLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
      if (Number.isFinite(parsedLength) && parsedLength > 0) {
        totals[idx] = parsedLength;
      }

      let blob: Blob;
      if (response.body) {
        const reader = response.body.getReader();
        const chunks: BlobPart[] = [];
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received[idx] += value.byteLength;
              emitProgress();
            }
          }
        } finally {
          reader.releaseLock();
        }
        const contentType = response.headers.get('Content-Type') || 'image/webp';
        blob = new Blob(chunks, { type: contentType });
      } else {
        blob = await response.blob();
        received[idx] = blob.size;
        if (totals[idx] === 0) totals[idx] = blob.size;
      }

      if (signal?.aborted) return null;
      const bitmap = await createImageBitmap(blob);
      doneFlags[idx] = true;
      if (totals[idx] > 0) received[idx] = Math.max(received[idx], totals[idx]);
      emitProgress();
      return bitmap;
    } catch (err) {
      if (signal?.aborted) return null;
      console.error('[RedSky86 Hero] Failed to load image:', url, err);
      doneFlags[idx] = true;
      emitProgress();
      return null;
    }
  };

  const bitmaps = await Promise.all(urls.map((url, idx) => fetchOne(url, idx)));
  if (!signal?.aborted) {
    onProgress(1);
  }
  return bitmaps;
}

export async function loadLogBitmaps(
  onProgress: (progress: number) => void,
  signal?: AbortSignal
): Promise<LoadedLogBitmaps> {
  const [bare, moss] = await loadImagesWithProgress(
    [LOG_BARE_URL, LOG_MOSS_URL],
    onProgress,
    signal
  );
  return {
    bare,
    moss,
    failed: !bare || !moss,
  };
}
