'use client';

import { Suspense } from 'react';
import { StationScreen } from '@/components/admin/StationScreen';

export default function KitchenPage() {
  return (
    <Suspense fallback={<p>Yükleniyor...</p>}>
      <StationScreen department="kitchen" title="🍳 Mutfak Sipariş Ekranı" description="Mutfak ürünleri için gelen siparişler" emptyTitle="Mutfakta bekleyen sipariş yok" />
    </Suspense>
  );
}
