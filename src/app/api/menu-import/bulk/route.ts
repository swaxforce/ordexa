import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const schema = z.object({
  branchId: z.string().uuid(),
  products: z.array(z.object({
    urun: z.string().trim().min(1).max(255),
    fiyat: z.number().positive().max(1_000_000),
    kategori: z.string().trim().max(50).transform((value) => value || 'Diğer'),
    stock: z.number().int().min(0).nullable().optional(),
    departman: z.enum(['kitchen', 'bar']).default('kitchen'),
    icon: z.string().max(50).default('🍽️'),
  })).min(1).max(500),
});

/** İçe aktarılan menüyü ekler. Yetkiyi RLS denetler: kullanıcı yalnız kendi şubesine yazabilir. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Oturum açmanız gerekiyor' }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ürün listesi hatalı: her üründe ad ve sıfırdan büyük fiyat olmalı' }, { status: 400 });
  }
  const { branchId, products } = parsed.data;

  const { data: existing, error: readError } = await supabase
    .from('categories').select('id, name').eq('branch_id', branchId);
  if (readError) return NextResponse.json({ error: 'Kategoriler okunamadı' }, { status: 500 });

  const categoryIds = new Map(existing.map((category) => [category.name, category.id]));
  const missing = [...new Set(products.map((product) => product.kategori))].filter((name) => !categoryIds.has(name));
  if (missing.length > 0) {
    const { data: created, error } = await supabase
      .from('categories')
      .insert(missing.map((name, index) => ({ branch_id: branchId, name, sort_order: existing.length + index })))
      .select('id, name');
    if (error) return NextResponse.json({ error: 'Kategoriler eklenemedi' }, { status: error.code === '42501' ? 403 : 500 });
    created.forEach((category) => categoryIds.set(category.name, category.id));
  }

  const { data: inserted, error } = await supabase
    .from('products')
    .insert(products.map((product) => ({
      branch_id: branchId,
      category_id: categoryIds.get(product.kategori)!,
      name: product.urun,
      price: product.fiyat,
      stock: product.stock ?? null,
      department: product.departman,
      icon: product.icon,
    })))
    .select('id');
  if (error) return NextResponse.json({ error: 'Ürünler eklenemedi' }, { status: error.code === '42501' ? 403 : 500 });

  return NextResponse.json({ success: true, createdCategories: missing.length, createdProducts: inserted.length });
}
