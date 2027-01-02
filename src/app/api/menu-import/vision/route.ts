import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { createClient } from '@/lib/supabase/server';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 4 * 1024 * 1024;

const PROMPT = `Restoran ya da kafe menüsünün fotoğrafındaki bütün ürünleri fiyatlarıyla çıkar.
Filigranları ve ürün açıklamalarını alma. Fiyatı yalnız sayı olarak yaz. Fiyatını okuyamadığın ürünü uydurma, atla.
Her ürüne şu kategorilerden en uygununu ver: Kahveler, Çaylar, Soğuk İçecekler, Tatlılar, Kahvaltılıklar, Burgerler ve Sandviçler, Pizzalar, Salatalar, Çorbalar, Ana Yemekler, Diğer.`;

/** Menü fotoğrafından ürün okur. Gemini kotası dışarıdan harcanmasın diye oturum ister. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Oturum açmanız gerekiyor' }, { status: 401 });

  // Hesabı olup hiçbir kafeye bağlı olmayan kişi kullanamaz (RLS boş döner)
  const { data: branches } = await supabase.from('branches').select('id').limit(1);
  if (!branches?.length) return NextResponse.json({ error: 'Bu işlem için yetkiniz yok' }, { status: 403 });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Fotoğraftan okuma şu an kapalı. Excel, metin ya da elle ekleme yöntemini kullanın.' }, { status: 503 });
  }

  const file = (await request.formData().catch(() => null))?.get('file');
  if (!(file instanceof File) || !TYPES.includes(file.type) || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'En fazla 4 MB JPG, PNG veya WebP yükleyin' }, { status: 400 });
  }

  try {
    const response = await new GoogleGenAI({ apiKey }).models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{
        role: 'user',
        parts: [
          { text: PROMPT },
          { inlineData: { mimeType: file.type, data: Buffer.from(await file.arrayBuffer()).toString('base64') } },
        ],
      }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: { name: { type: Type.STRING }, price: { type: Type.NUMBER }, category: { type: Type.STRING } },
            required: ['name', 'price', 'category'],
          },
        },
      },
    });
    const items = JSON.parse(response.text || '[]') as { name: string; price: number; category: string }[];
    return NextResponse.json({ success: true, data: items.filter((item) => item.name?.trim() && item.price > 0) });
  } catch (error) {
    console.error('Menü okuma hatası:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Fotoğraf okunamadı, lütfen tekrar deneyin' }, { status: 502 });
  }
}
