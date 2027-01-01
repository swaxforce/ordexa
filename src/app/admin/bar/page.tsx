'use client';

import { Suspense } from 'react';
import { StationScreen } from '@/components/admin/StationScreen';

export default function BarPage() {
  return (
    <Suspense fallback={<p>Yükleniyor...</p>}>
      <StationScreen department="bar" title="🍹 Bar Sipariş Ekranı" description="İçecekler için gelen siparişler" emptyTitle="Barda bekleyen sipariş yok" />
    </Suspense>
  );
}
