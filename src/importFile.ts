export type ImportKind = 'image' | 'pdf';

/** Største PDF vi sender. Holder forespørselen godt under grensen på 32 MB etter base64. */
export const MAX_PDF_BYTES = 15 * 1024 * 1024;

/** Finner filtypen. Android oppgir av og til tom type, så filendelsen sjekkes også. */
export function importKind(file: { name: string; type: string }): ImportKind | null {
  const type = file.type.toLowerCase();
  if (type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name)) return 'image';
  return null;
}

/** Gjør bildet mindre (maks 2000 px) og returnerer base64 JPEG. */
export async function shrinkImage(file: File): Promise<{ data: string; url: string }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('Klarte ikke å åpne bildet. Prøv et bilde i JPEG- eller PNG-format.');
  }
  const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const url = c.toDataURL('image/jpeg', 0.85);
  return { data: url.split(',')[1], url };
}

export async function readPdf(file: File): Promise<string> {
  if (file.size > MAX_PDF_BYTES) throw new Error('PDF-en er for stor (maks 15 MB).');
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('Klarte ikke å lese filen.'));
    r.readAsDataURL(file);
  });
}
