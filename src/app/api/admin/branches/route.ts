import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { usernameToEmail } from '@/lib/utils/username';

const schema = z.object({
  name: z.string().trim().min(1, 'Şube adı zorunlu').max(255),
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Kullanıcı adı yalnız küçük harf, rakam ve tire içerebilir'),
  initialPassword: z.string().min(10, 'İlk şifre en az 10 karakter olmalı').max(72),
});

/** Yeni kafe + yönetici hesabı açar. Yalnız platform yöneticisi. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Oturum açmanız gerekiyor' }, { status: 401 });

  const { data: profile } = await supabase
    .from('profiles').select('is_platform_admin, is_active').eq('id', user.id).maybeSingle();
  if (!profile?.is_platform_admin || !profile.is_active) {
    return NextResponse.json({ error: 'Bu işlem için yetkiniz yok' }, { status: 403 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { name, slug, initialPassword } = parsed.data;

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Sunucuda SUPABASE_SERVICE_ROLE_KEY tanımlı değil' }, { status: 503 });
  }
  const { supabaseAdmin } = await import('@/lib/supabase/admin');

  const email = usernameToEmail(slug);
  const { data: created, error: userError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: initialPassword,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (userError || !created.user) {
    const taken = userError?.code === 'email_exists';
    return NextResponse.json(
      { error: taken ? 'Bu kullanıcı adı daha önce kullanılmış' : 'Yönetici hesabı açılamadı' },
      { status: taken ? 409 : 502 }
    );
  }

  // Kullanıcının kendi oturumuyla çağrılır: yetkiyi veritabanı bir kez daha denetler.
  const { error } = await supabase.rpc('create_organization_with_branch', {
    p_organization_name: name,
    p_branch_name: name,
    p_branch_slug: slug,
    p_owner_email: email,
    p_owner_full_name: name,
  });
  if (error) {
    await supabaseAdmin.auth.admin.deleteUser(created.user.id);
    const taken = error.code === '23505';
    return NextResponse.json(
      { error: taken ? 'Bu kullanıcı adı başka bir kafede kullanılıyor' : 'Kafe oluşturulamadı' },
      { status: taken ? 409 : 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
