'use client';

import { useCallback, useState, useEffect, Suspense } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { createClient } from '@/lib/supabase/client';
import { getOpenOrders, OrderAdminSelect } from '@/lib/db/services/orderService';
import { useBranchRealtime } from '@/hooks/useBranchRealtime';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';

function WaiterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const branchId = searchParams.get('branch_id');
  
  const [serviceCalls, setServiceCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tables, setTables] = useState<any[]>([]);
  const [activeOrders, setActiveOrders] = useState<OrderAdminSelect[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'calls' | 'orders'>('calls');

  // Play bell sound when new service call arrives
  const playBellSound = () => {
    const audio = new Audio('/sounds/bell.ogg');
    audio.play().catch(console.error);
  };

  const fetchAll = useCallback(async () => {
    if (!branchId) {
      setError('Kafe bilgisi bulunamadı');
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const [calls, tableRows, orders] = await Promise.all([
      supabase
        .from('service_calls')
        .select('id, type, status, created_at, tables(table_number, name)')
        .eq('branch_id', branchId)
        .in('status', ['pending', 'active'])
        .order('created_at', { ascending: false }),
      supabase
        .from('tables')
        .select('id, table_number, name, capacity')
        .eq('branch_id', branchId)
        .eq('is_active', true)
        .is('archived_at', null),
      getOpenOrders(branchId),
    ]);

    if (calls.error || tableRows.error || !orders.ok) {
      setError('Bilgiler yüklenemedi, yeniden deneniyor');
    } else {
      setError(null);
      setServiceCalls(calls.data);
      setTables([...tableRows.data].sort((a, b) => a.table_number.localeCompare(b.table_number, 'tr', { numeric: true })));
      setActiveOrders(orders.data);
    }
    setLoading(false);
  }, [branchId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useBranchRealtime(branchId, ['service_calls', 'orders'], (table, event) => {
    if (table === 'service_calls' && event === 'INSERT') playBellSound();
    fetchAll();
  });

  const updateServiceCallStatus = async (callId: string, status: 'active' | 'completed') => {
    const { error } = await createClient().from('service_calls').update({ status }).eq('id', callId);
    if (error) alert('Çağrı güncellenemedi');
    fetchAll();
  };

  const getServiceCallIcon = (type: string) => {
    switch (type) {
      case 'waiter': return '🧑‍🍳';
      case 'bill_cash': return '💵';
      case 'bill_card': return '💳';
      default: return '🔔';
    }
  };

  const getServiceCallLabel = (type: string) => {
    switch (type) {
      case 'waiter': return 'Garson Çağırma';
      case 'bill_cash': return 'Nakit Ödeme';
      case 'bill_card': return 'Kartla Ödeme';
      default: return 'Hizmet Çağrısı';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending': return <Badge className="bg-yellow-500">Bekliyor</Badge>;
      case 'active': return <Badge className="bg-blue-500">Kabul Edildi</Badge>;
      default: return <Badge>{status}</Badge>;
    }
  };

  const getOrderStatusBadge = (status: string) => {
    switch (status) {
      case 'pending': return <Badge className="bg-yellow-500">Bekliyor</Badge>;
      case 'confirmed': return <Badge className="bg-purple-500">Onaylandı</Badge>;
      case 'served': return <Badge className="bg-teal-600">Servis edildi</Badge>;
      case 'preparing': return <Badge className="bg-orange-500">Hazırlanıyor</Badge>;
      case 'ready': return <Badge className="bg-green-500">Hazır</Badge>;
      default: return <Badge>{status}</Badge>;
    }
  };

  const getOrdersByTable = (tableId: string) => {
    return activeOrders.filter(order => order.table_id === tableId);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-8">
        <div className="max-w-4xl mx-auto space-y-4">
          <Skeleton className="h-8 w-48" />
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="bg-background"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Garson Paneli</h1>
            <p className="text-muted-foreground">Anlık hizmet çağrıları ve masa takibi</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => router.push(`/admin/menu?branch_id=${branchId}`)}
            >
              📋 Menü
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push(`/admin/orders?branch_id=${branchId}`)}
            >
              📋 Siparişler
            </Button>
          </div>
        </div>

        {error && <p role="alert" className="text-destructive">{error}</p>}

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b">
          <Button
            variant={activeTab === 'calls' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('calls')}
            className="rounded-b-none"
          >
            🔔 Hizmet Çağrıları ({serviceCalls.length})
          </Button>
          <Button
            variant={activeTab === 'orders' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('orders')}
            className="rounded-b-none"
          >
            🍽️ Masa & Sipariş Takibi ({activeOrders.length})
          </Button>
        </div>

        {activeTab === 'calls' ? (
          <>
            {serviceCalls.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
              >
                <Card className="max-w-md mx-auto">
                  <CardContent className="pt-12 text-center">
                    <div className="text-6xl mb-4">🔔</div>
                    <h3 className="text-xl font-semibold mb-2">Çağrı Yok</h3>
                    <p className="text-muted-foreground">Yeni hizmet çağrıları burada görünecek</p>
                  </CardContent>
                </Card>
              </motion.div>
            ) : (
              <div className="space-y-4">
                <AnimatePresence>
                  {serviceCalls.map((call) => (
                    <motion.div
                      key={call.id}
                      initial={{ opacity: 0, y: -50, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, x: 100, scale: 0.9 }}
                      transition={{ 
                        type: 'spring',
                        stiffness: 300,
                        damping: 25,
                      }}
                      className={`relative ${
                        call.status === 'pending' 
                          ? 'ring-2 ring-yellow-500 ring-opacity-50 rounded-lg' 
                          : ''
                      }`}
                    >
                      {call.status === 'pending' && (
                        <motion.div
                          className="absolute inset-0 rounded-lg"
                          animate={{
                            boxShadow: [
                              '0 0 0 0 rgba(234, 179, 8, 0.7)',
                              '0 0 0 10px rgba(234, 179, 8, 0)',
                            ],
                          }}
                          transition={{
                            duration: 1.5,
                            repeat: Infinity,
                            repeatType: 'loop',
                          }}
                        />
                      )}
                      <Card className="border-l-4 border-l-primary relative">
                        <CardHeader>
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <div className="text-3xl">{getServiceCallIcon(call.type)}</div>
                              <div>
                                <CardTitle className="text-lg">{getServiceCallLabel(call.type)}</CardTitle>
                                <CardDescription>
                                  {call.tables?.name || `Masa ${call.tables?.table_number ?? 'bilinmiyor'}`} • {new Date(call.created_at).toLocaleString('tr-TR')}
                                </CardDescription>
                              </div>
                            </div>
                            {getStatusBadge(call.status)}
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="flex gap-2">
                            {call.status === 'pending' && (
                              <Button
                                onClick={() => updateServiceCallStatus(call.id, 'active')}
                                size="sm"
                                className="bg-blue-500 hover:bg-blue-600"
                              >
                                Kabul Et
                              </Button>
                            )}
                            {call.status === 'active' && (
                              <Button
                                onClick={() => updateServiceCallStatus(call.id, 'completed')}
                                size="sm"
                                className="bg-green-500 hover:bg-green-600"
                              >
                                Tamamla
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </>
        ) : (
          <>
            {tables.length === 0 ? (
              <Card>
                <CardContent className="pt-12 text-center">
                  <div className="text-6xl mb-4">🪑</div>
                  <h3 className="text-xl font-semibold mb-2">Masa Yok</h3>
                  <p className="text-muted-foreground">Henüz aktif masa bulunmuyor</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {tables.map((table) => {
                  const tableOrders = getOrdersByTable(table.id);
                  return (
                    <motion.div
                      key={table.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3 }}
                    >
                      <Card className={`border-l-4 ${tableOrders.length > 0 ? 'border-l-green-500' : 'border-l-gray-300'}`}>
                        <CardHeader>
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-lg">
                              {table.name || `Masa ${table.table_number}`}
                            </CardTitle>
                            {tableOrders.length > 0 && (
                              <Badge className="bg-green-500">{tableOrders.length} Sipariş</Badge>
                            )}
                          </div>
                          <CardDescription>
                            Kapasite: {table.capacity} kişi
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          {tableOrders.length === 0 ? (
                            <p className="text-sm text-muted-foreground">Aktif sipariş yok</p>
                          ) : (
                            <div className="space-y-3">
                              {tableOrders.map((order) => (
                                <div key={order.id} className="border rounded-lg p-3 bg-background">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm font-medium">#{order.order_number}</span>
                                    {getOrderStatusBadge(order.status)}
                                  </div>
                                  <div className="space-y-1">
                                    {order.items.map((item) => (
                                      <div key={item.id} className="text-sm flex justify-between">
                                        <span>{item.quantity}x {item.product_name}</span>
                                        <span className="text-muted-foreground">
                                          {item.status === 'ready' ? '✅ Hazır' : 
                                           item.status === 'preparing' ? '👨‍🍳 Hazırlanıyor' : '⏳ Bekliyor'}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background p-8"><Skeleton className="h-8 w-48" /></div>}>
      <WaiterContent />
    </Suspense>
  );
}
