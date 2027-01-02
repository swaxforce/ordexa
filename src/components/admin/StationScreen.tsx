'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { advanceOrderItems, getClosedOrders, getOpenOrders, OrderAdminSelect } from '@/lib/db/services/orderService';
import { useBranchRealtime } from '@/hooks/useBranchRealtime';
import { ORDER_STATUSES } from '@/lib/db/validators/order.schema';
import { formatPrice } from '@/lib/cart';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface Props {
  department: 'kitchen' | 'bar';
  title: string;
  description: string;
  emptyTitle: string;
}

const STATUS_LABELS = { pending: 'Bekliyor', preparing: 'Hazırlanıyor', ready: 'Hazır' } as const;
const STATUS_COLORS = { pending: 'bg-orange-500', preparing: 'bg-yellow-500', ready: 'bg-green-500' } as const;

/** Mutfak ve bar ekranı: aynı ekran, farklı bölümün kalemleri. */
export function StationScreen({ department, title, description, emptyTitle }: Props) {
  const branchId = useSearchParams().get('branch_id');
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [orders, setOrders] = useState<OrderAdminSelect[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const itemsOf = useCallback(
    (order: OrderAdminSelect) => order.items.filter((item) => (item.product_department === 'bar') === (department === 'bar')),
    [department]
  );

  const load = useCallback(async () => {
    if (!branchId) {
      setError('Kafe bilgisi bulunamadı');
      return;
    }
    const result = tab === 'active' ? await getOpenOrders(branchId) : await getClosedOrders(branchId);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setError(null);
    setOrders(result.data.filter((order) => itemsOf(order).length > 0
      && (tab === 'history' || order.status !== ORDER_STATUSES.SERVED)));
  }, [branchId, tab, itemsOf]);

  useEffect(() => {
    setOrders(null);
    load();
  }, [load]);
  useBranchRealtime(branchId, ['orders'], load);

  const advance = async (order: OrderAdminSelect, status: 'preparing' | 'ready') => {
    if (!branchId) return;
    setUpdatingId(order.id);
    const result = await advanceOrderItems(branchId, order, itemsOf(order).map((item) => item.id), status);
    await load();
    if (!result.ok) setError(result.error.message);
    setUpdatingId(null);
  };

  // En eski sipariş önce hazırlanır
  const list = tab === 'active' ? [...(orders || [])].reverse() : orders || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className="text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant={tab === 'active' ? 'default' : 'outline'} aria-pressed={tab === 'active'} onClick={() => setTab('active')}>Aktif Siparişler</Button>
          <Button variant={tab === 'history' ? 'default' : 'outline'} aria-pressed={tab === 'history'} onClick={() => setTab('history')}>Geçmiş Siparişler</Button>
        </div>
      </div>

      {error && <p role="alert" className="text-destructive">{error}</p>}

      {!orders ? !error && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <h2 className="text-xl font-semibold">{tab === 'active' ? emptyTitle : 'Henüz geçmiş sipariş yok'}</h2>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {list.map((order) => {
            const items = itemsOf(order);
            const stage = items.every((item) => item.status === 'ready') ? 'ready'
              : items.some((item) => item.status !== 'pending') ? 'preparing' : 'pending';
            const completed = order.status === ORDER_STATUSES.COMPLETED;
            return (
              <Card key={order.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-lg">{order.table_label}</CardTitle>
                    {tab === 'active'
                      ? <Badge className={STATUS_COLORS[stage]}>{STATUS_LABELS[stage]}</Badge>
                      : <Badge className={completed ? 'bg-green-500' : 'bg-red-500'}>{completed ? 'Tamamlandı' : 'İptal'}</Badge>}
                  </div>
                  <CardDescription>
                    {order.order_number} • {tab === 'active'
                      ? new Date(order.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
                      : new Date(order.completed_at || order.created_at).toLocaleString('tr-TR')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-2 rounded border border-border p-2">
                        <div className="min-w-0">
                          <span className="break-words font-medium">{item.quantity}x {item.product_name}</span>
                          {item.special_instructions && <p className="text-sm text-muted-foreground">{item.special_instructions}</p>}
                        </div>
                        {tab === 'history' && <span className="text-sm text-muted-foreground">{formatPrice(item.total_price)}</span>}
                      </li>
                    ))}
                  </ul>
                  {order.special_requests && (
                    <p className="break-words rounded-lg bg-yellow-50 p-3 text-sm text-stone-900"><strong>Özel istek:</strong> {order.special_requests}</p>
                  )}
                  {tab === 'active' && stage !== 'ready' && (
                    <Button className="w-full" disabled={updatingId === order.id} onClick={() => advance(order, stage === 'pending' ? 'preparing' : 'ready')}>
                      {updatingId === order.id ? '...' : stage === 'pending' ? 'Hazırlamaya başla' : 'Hazır'}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
