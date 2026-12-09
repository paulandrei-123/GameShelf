const MAX_HEIGHT = 800;

const encode = async (source: Blob, maxSide: number): Promise<Blob> => {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that image'))), 'image/jpeg', 0.85),
  );
};

/** Small images (everything from Wikipedia) are kept as they are; big ones are scaled down. */
export const prepareCover = async (source: Blob): Promise<Blob> =>
  source.type === 'image/jpeg' && source.size < 150_000 ? source : encode(source, MAX_HEIGHT);

export const preparePhoto = (source: Blob): Promise<Blob> => encode(source, 1800);

export const blobToDataURL = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const dataURLToBlob = (dataURL: string): Blob => {
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(dataURL);
  if (!match) throw new Error('The backup contains a cover that is not an image');
  return new Blob([Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0))], { type: match[1] });
};
