'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getOrderStatus, isUuid, PublicOrder, submitReview } from '@/lib/db/services/customerService';
import { formatPrice } from '@/lib/cart';
import { ORDER_STATUSES } from '@/lib/db/validators/order.schema';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const STEPS = ['Alındı', 'Hazırlanıyor', 'Hazır', 'Servis edildi'];
const STEP_OF: Record<string, number> = {
  [ORDER_STATUSES.PENDING]: 0,
  [ORDER_STATUSES.CONFIRMED]: 0,
  [ORDER_STATUSES.PREPARING]: 1,
  [ORDER_STATUSES.READY]: 2,
  [ORDER_STATUSES.SERVED]: 3,
  [ORDER_STATUSES.COMPLETED]: 3,
};
const LABELS: Record<string, string> = {
  [ORDER_STATUSES.PENDING]: 'Siparişiniz alındı, onay bekliyor',
  [ORDER_STATUSES.CONFIRMED]: 'Siparişiniz onaylandı',
  [ORDER_STATUSES.PREPARING]: 'Siparişiniz hazırlanıyor',
  [ORDER_STATUSES.READY]: 'Siparişiniz hazır, masanıza geliyor',
  [ORDER_STATUSES.SERVED]: 'Afiyet olsun!',
  [ORDER_STATUSES.COMPLETED]: 'Afiyet olsun, yine bekleriz!',
  [ORDER_STATUSES.CANCELLED]: 'Siparişiniz iptal edildi',
};
const CLOSED: string[] = [ORDER_STATUSES.COMPLETED, ORDER_STATUSES.CANCELLED];
const REFRESH_MS = 8000;

function ReviewForm({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const result = await submitReview(orderId, rating, comment);
    if (result.ok) onDone();
    else setError(result.error.message);
  };

  return (
    <section className="space-y-3 rounded-card bg-card p-6 shadow-sm">
      <h2 className="text-lg font-medium">Nasıldı?</h2>
      <div role="radiogroup" aria-label="Puanınız" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button key={star} type="button" role="radio" aria-checked={rating === star} aria-label={`${star} yıldız`}
            onClick={() => setRating(star)} className={`h-11 w-11 text-3xl ${star <= rating ? '' : 'opacity-30 grayscale'}`}>⭐</button>
        ))}
      </div>
      <Textarea aria-label="Görüşünüz" value={comment} maxLength={1000} rows={2} onChange={(e) => setComment(e.target.value)} placeholder="Görüşünüz (isteğe bağlı)" />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button onClick={send} disabled={rating === 0}>Gönder</Button>
    </section>
  );
}

function OrderStatusContent() {
  const params = useSearchParams();
  const orderId = params.get('order_id') || '';
  const table = params.get('table') || '';
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);

  const refresh = useCallback(async () => {
    const result = await getOrderStatus(orderId);
    if (result.ok) {
      setOrder(result.data);
      setError(null);
    } else {
      setError(result.error.message);
    }
  }, [orderId]);

  useEffect(() => { refresh(); }, [refresh]);

  const closed = order ? CLOSED.includes(order.status) : false;
  useEffect(() => {
    if (closed) return;
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [closed, refresh]);

  const menuLink = isUuid(table) && (
    <Link href={`/order/${table}`} className="block rounded-button border border-border bg-card p-3 text-center font-medium">Menüye dön</Link>
  );

  if (!order) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-4 pt-16 text-center">
        <p className={error ? 'text-destructive' : 'text-muted-foreground'} role={error ? 'alert' : 'status'}>{error || 'Sipariş yükleniyor...'}</p>
        {error && menuLink}
      </div>
    );
  }

  const step = STEP_OF[order.status] ?? 0;
  const cancelled = order.status === ORDER_STATUSES.CANCELLED;
  const canReview = order.feedback && !order.reviewed && !reviewed
    && [ORDER_STATUSES.SERVED, ORDER_STATUSES.COMPLETED].includes(order.status as any);

  return (
    <div className="mx-auto max-w-md space-y-4 p-4 py-8">
      <section className="space-y-4 rounded-card bg-card p-6 shadow-sm">
        <div>
          <p className="text-sm text-muted-foreground">Sipariş {order.order_number}</p>
          <h1 className="text-xl font-medium" aria-live="polite">{LABELS[order.status] || 'Siparişiniz işleniyor'}</h1>
        </div>
        {!cancelled && (
          <ol className="grid grid-cols-4 gap-2 text-center text-xs">
            {STEPS.map((label, index) => (
              <li key={label} aria-current={index === step ? 'step' : undefined} className={index <= step ? 'font-medium' : 'text-muted-foreground'}>
                <span className={`mb-2 block h-2 rounded-pill ${index <= step ? 'bg-primary' : 'bg-border'}`} />
                {label}
              </li>
            ))}
          </ol>
        )}
        {error && <p className="text-sm text-muted-foreground">Durum şu an yenilenemiyor, tekrar deneniyor.</p>}
      </section>

      <section className="space-y-2 rounded-card bg-card p-6 shadow-sm">
        <h2 className="sr-only">Sipariş içeriği</h2>
        {order.items.map((item, index) => (
          <div key={index} className="flex justify-between gap-4">
            <span className="min-w-0 break-words">{item.quantity} × {item.name}</span>
            <span className="flex-shrink-0 tabular-nums">{formatPrice(item.total_price)}</span>
          </div>
        ))}
        <dl className="space-y-1 border-t border-border pt-3 text-sm">
          {order.discount_amount > 0 && <div className="flex justify-between"><dt>İndirim</dt><dd className="tabular-nums">−{formatPrice(order.discount_amount)}</dd></div>}
          {order.tax_amount > 0 && <div className="flex justify-between"><dt>KDV</dt><dd className="tabular-nums">{formatPrice(order.tax_amount)}</dd></div>}
          <div className="flex justify-between text-base font-medium"><dt>Toplam</dt><dd className="tabular-nums">{formatPrice(order.final_amount)}</dd></div>
        </dl>
      </section>

      {canReview && <ReviewForm orderId={orderId} onDone={() => setReviewed(true)} />}
      {reviewed && <p role="status" className="text-center">Değerlendirmeniz için teşekkürler!</p>}
      {menuLink}
    </div>
  );
}

export default function OrderStatusPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center">Yükleniyor...</p>}>
      <OrderStatusContent />
    </Suspense>
  );
}
