'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getHomePath, logout } from '@/lib/db/services/authService';
import { Button } from '@/components/ui/button';

/** Giriş yapmış kullanıcıyı yetkisine göre kendi sayfasına gönderir. */
export default function AdminHomePage() {
  const router = useRouter();
  const [noAccess, setNoAccess] = useState(false);

  useEffect(() => {
    getHomePath().then((home) => (home ? router.replace(home) : setNoAccess(true)));
  }, [router]);

  if (!noAccess) return <p className="p-8 text-center">Yükleniyor...</p>;
  return (
    <div className="p-8 text-center space-y-4">
      <p>Bu hesap bir kafeye bağlı değil.</p>
      <Button onClick={logout}>Çıkış Yap</Button>
    </div>
  );
}
