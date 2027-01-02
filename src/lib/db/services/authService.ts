import { createClient } from '@/lib/supabase/client';
import { ServiceResult } from '../types';
import { usernameToEmail } from '@/lib/utils/username';

export interface LoginInput {
  username: string;
  password: string;
}

/**
 * Giriş tarayıcıda yapılır: Supabase oturum çerezini burada yazar.
 * (Sunucu işleminden yapılınca oturum hiç kaydedilmiyordu.)
 */
export async function login(input: LoginInput): Promise<ServiceResult<{ home: string }>> {
  const supabase = createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(input.username),
    password: input.password,
  });

  if (error) {
    const invalid = error.status === 400;
    return {
      ok: false,
      error: {
        code: invalid ? 'INVALID_CREDENTIALS' : 'AUTH_ERROR',
        message: invalid ? 'Geçersiz kullanıcı adı veya şifre' : 'Giriş yapılamadı, lütfen tekrar deneyin',
        details: error.message,
      },
    };
  }

  const home = await getHomePath();
  if (!home) {
    await supabase.auth.signOut();
    return { ok: false, error: { code: 'NO_BRANCH', message: 'Bu hesap bir kafeye bağlı değil' } };
  }
  return { ok: true, data: { home } };
}

/** Oturumdaki kullanıcının açılış sayfası; oturum ya da yetki yoksa null. */
export async function getHomePath(): Promise<string | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles').select('is_platform_admin, is_active').eq('id', user.id).maybeSingle();
  if (!profile?.is_active) return null;
  if (profile.is_platform_admin) return '/admin/super';

  // RLS yalnız yetkili olunan şubeleri döndürür
  const { data: branches } = await supabase
    .from('branches').select('id').order('created_at', { ascending: true }).limit(1);
  return branches?.[0] ? `/admin/orders?branch_id=${branches[0].id}` : null;
}

export async function logout(): Promise<void> {
  await createClient().auth.signOut();
  // Tam yenileme: bellekteki veriler bir sonraki kullanıcıya kalmasın
  window.location.assign('/admin/login');
}
