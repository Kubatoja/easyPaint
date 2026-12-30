/**
 * Bitmaps live outside the store: the document only references them by id, so
 * undo snapshots stay tiny no matter how many screenshots are on the canvas.
 */
export interface Asset {
  id: string;
  canvas: HTMLCanvasElement;
  blob?: Blob;
}

const assets = new Map<string, Asset>();

export function createId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function createCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

export function get2d(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings) {
  return canvas.getContext('2d', options) as CanvasRenderingContext2D;
}

export function getAsset(id: string) {
  return assets.get(id);
}

export function addCanvasAsset(canvas: HTMLCanvasElement, blob?: Blob, id = createId()): Asset {
  const asset: Asset = { id, canvas, blob };
  assets.set(id, asset);
  return asset;
}

export async function addBlobAsset(blob: Blob, id?: string): Promise<Asset> {
  const url = URL.createObjectURL(blob);
  try {
    // <img> rather than createImageBitmap: it also handles SVG files and EXIF rotation.
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = createCanvas(img.naturalWidth || 300, img.naturalHeight || 300);
    get2d(canvas).drawImage(img, 0, 0, canvas.width, canvas.height);
    return addCanvasAsset(canvas, blob, id);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise(function run(resolve, reject) {
    canvas.toBlob(function done(blob) {
      if (blob) resolve(blob);
      else reject(new Error('Canvas is too large to encode'));
    }, 'image/png');
  });
}

export async function getAssetBlob(id: string) {
  const asset = assets.get(id);
  if (!asset) return null;
  asset.blob ??= await canvasToBlob(asset.canvas);
  return asset.blob;
}
