import { createClient } from '@/lib/supabase/client';

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 5 * 1024 * 1024;

/** Ürün görselini şubenin kendi klasörüne yükler; başka klasöre yazmayı veritabanı engeller. */
export async function uploadFileToStorage(
  file: File,
  branchId: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const extension = EXTENSIONS[file.type];
  if (!extension) return { ok: false, error: 'Yalnız JPG, PNG veya WebP yükleyebilirsiniz' };
  if (file.size > MAX_BYTES) return { ok: false, error: 'Görsel en fazla 5 MB olabilir' };

  const bucket = createClient().storage.from('product-images');
  const { data, error } = await bucket.upload(`${branchId}/${crypto.randomUUID()}.${extension}`, file);
  if (error) {
    console.error('Storage upload error:', error.message);
    return { ok: false, error: 'Dosya sunucuya yüklenemedi' };
  }
  return { ok: true, url: bucket.getPublicUrl(data.path).data.publicUrl };
}
