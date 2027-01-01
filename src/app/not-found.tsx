import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Sayfa bulunamadı' };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 p-4 py-24 text-center">
      <h1 className="text-2xl font-medium">Sayfa bulunamadı</h1>
      <p className="text-muted-foreground">Sipariş vermek istiyorsanız masadaki QR kodu yeniden okutun.</p>
      <Link href="/admin" className="inline-block rounded-button border border-border bg-card px-6 py-3 font-medium">Yönetim paneline git</Link>
    </div>
  );
}
