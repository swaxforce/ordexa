import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  const { supabase, user, response } = await updateSession(request);
  const isLogin = request.nextUrl.pathname === '/admin/login';

  const redirectTo = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = '';
    const redirect = NextResponse.redirect(url);
    // Yenilenen oturum çerezleri yönlendirmede kaybolmasın
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!user) return isLogin ? response : redirectTo('/admin/login');
  if (isLogin) return redirectTo('/admin');

  if (request.nextUrl.pathname.startsWith('/admin/super')) {
    const { data: profile } = await supabase
      .from('profiles').select('is_platform_admin').eq('id', user.id).maybeSingle();
    if (!profile?.is_platform_admin) return redirectTo('/admin');
  }

  return response;
}

// Müşteri sayfaları oturum istemez; middleware yalnız yönetim panelinde çalışır.
export const config = {
  matcher: ['/admin/:path*'],
};
