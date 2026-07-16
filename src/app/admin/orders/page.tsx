'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  getOrdersByCafe,
  updateOrderStatusForCafe,
  updatePaymentStatusForCafe,
  archiveOrderToHistory,
  updateMonthlyRevenue,
  getOrderHistoryByCafe,
  bulkDeleteOrders,
  OrderAdminSelect
} from '@/lib/db/services/orderService';
import { 
  getTablesByCafe,
  TableAdminSelect 
} from '@/lib/db/services/tableService';
import { getAverageRating } from '@/lib/db/services/reviewService';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '@/lib/db/validators/order.schema';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
// import { useToastClient } from '@/hooks/use-toast';

export const dynamic = 'force-dynamic';

function AdminOrdersContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const cafeId = searchParams.get('cafe_id');
  const [orders, setOrders] = useState<OrderAdminSelect[]>([]);
  const [tables, setTables] = useState<TableAdminSelect[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderAdminSelect | null>(null);
  const [tableChangeModalOpen, setTableChangeModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [newTableId, setNewTableId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('cash');
  const [averageRating, setAverageRating] = useState<{ average: number; count: number }>({ average: 0, count: 0 });
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [orderHistory, setOrderHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);

  const fetchData = React.useCallback(async () => {
    if (!cafeId) {
      setLoading(false);
      setError("Kafe bilgisi bulunamadı");
      return;
    }

    setLoading(true);

    const [ordersResult, tablesResult, ratingResult] = await Promise.all([
      getOrdersByCafe(cafeId),
      getTablesByCafe(cafeId),
      getAverageRating(cafeId),
    ]);

    if (ordersResult.ok) {
      setOrders(ordersResult.data);
    } else {
      setError(`${ordersResult.error.message}`);
    }

    if (tablesResult.ok) {
      setTables(tablesResult.data);
    }

    if (ratingResult.ok) {
      setAverageRating(ratingResult.data);
    }

    setLoading(false);
  }, [cafeId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Fetch order history when tab changes to history
  useEffect(() => {
    async function fetchHistory() {
      if (!cafeId || activeTab !== 'history') return;

      setHistoryLoading(true);
      const historyResult = await getOrderHistoryByCafe(cafeId, 100);
      if (historyResult.ok) {
        setOrderHistory(historyResult.data);
      }
      setHistoryLoading(false);
    }

    fetchHistory();
  }, [cafeId, activeTab]);

  // Calculate daily product sales
  const dailyProductSales = React.useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const productMap = new Map<string, { productName: string; quantity: number; totalAmount: number }>();
    
    orders.forEach(order => {
      const orderDate = new Date(order.created_at);
      if (orderDate >= today && order.status === 'completed' && order.items) {
        order.items.forEach((item: any) => {
          const existing = productMap.get(item.product_id);
          if (existing) {
            existing.quantity += item.quantity;
            existing.totalAmount += item.total_price;
          } else {
            productMap.set(item.product_id, {
              productName: item.product_name || item.product_id,
              quantity: item.quantity,
              totalAmount: item.total_price
            });
          }
        });
      }
    });
    
    return Array.from(productMap.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [orders]);


  const handleStatusUpdate = async (orderId: string, newStatus: string) => {
    if (!cafeId) {
      alert("Kafe bilgisi bulunamadı");
      return;
    }

    setUpdatingOrderId(orderId);
    const result = await updateOrderStatusForCafe(cafeId, orderId, { status: newStatus });

    if (result.ok) {
      // If order is cancelled, archive to history and remove from active list
      if (newStatus === ORDER_STATUSES.CANCELLED) {
        const order = orders.find(o => o.id === orderId);
        if (order) {
          await archiveOrderToHistory(orderId, ORDER_STATUSES.CANCELLED, order.payment_method || undefined, order.payment_status || undefined);
        }
        // Remove cancelled order from active orders list
        setOrders(orders.filter(order => order.id !== orderId));
      } else {
        setOrders(orders.map(order =>
          order.id === orderId ? { ...order, status: newStatus } : order
        ));
      }
    } else {
      alert(result.error.message);
    }

    setUpdatingOrderId(null);
  };

  const handleTableChange = async () => {
    if (!cafeId || !selectedOrder || !newTableId) {
      alert("Eksik bilgi");
      return;
    }

    // Note: This would require a new service function to update table_id
    // For now, we'll alert that this feature needs backend support
    alert("Masa değiştirme özelliği için backend güncellemesi gerekli");
    setTableChangeModalOpen(false);
    setNewTableId(null);
  };

  const handlePayment = async () => {
    if (!cafeId || !selectedOrder) {
      alert("Eksik bilgi");
      return;
    }

    setUpdatingOrderId(selectedOrder.id);

    // Update payment status and complete order
    const result = await updatePaymentStatusForCafe(cafeId, selectedOrder.id, {
      payment_status: PAYMENT_STATUSES.PAID,
      payment_method: paymentMethod,
    });

    if (result.ok) {
      // Also update order status to completed
      const statusResult = await updateOrderStatusForCafe(cafeId, selectedOrder.id, {
        status: ORDER_STATUSES.COMPLETED,
      });

      if (statusResult.ok) {
        // Archive order to history
        await archiveOrderToHistory(selectedOrder.id, ORDER_STATUSES.COMPLETED, paymentMethod, PAYMENT_STATUSES.PAID);

        // Update monthly revenue
        await updateMonthlyRevenue(cafeId, selectedOrder.final_amount);

        // Remove completed order from active orders list
        setOrders(orders.filter(order => order.id !== selectedOrder.id));
        alert("Ödeme alındı ve hesap kapatıldı");
      }
    } else {
      alert(result.error.message);
    }
    
    setUpdatingOrderId(null);
    setPaymentModalOpen(false);
    setSelectedOrder(null);
  };

  const handleBulkDeleteOrders = async () => {
    if (!cafeId) {
      alert("Kafe ID bulunamadı");
      return;
    }

    if (selectedOrders.size === 0) {
      alert("Lütfen silmek için en az bir sipariş seçin");
      return;
    }

    if (!confirm(`${selectedOrders.size} siparişi silmek istediğinizden emin misiniz?`)) return;

    setIsDeletingBulk(true);
    
    // Optimistic UI: Remove selected orders from local state immediately
    const selectedIdsArray = Array.from(selectedOrders);
    setOrders(orders.filter(o => !selectedOrders.has(o.id)));
    setSelectedOrders(new Set());

    const result = await bulkDeleteOrders(cafeId, selectedIdsArray);
    if (!result.ok) {
      alert(result.error.message);
      // Revert optimistic update on error
      fetchData();
    }

    setIsDeletingBulk(false);
  };

  const toggleOrderSelection = (orderId: string) => {
    const newSelected = new Set(selectedOrders);
    if (newSelected.has(orderId)) {
      newSelected.delete(orderId);
    } else {
      newSelected.add(orderId);
    }
    setSelectedOrders(newSelected);
  };

  const toggleAllOrders = () => {
    if (selectedOrders.size === orders.length) {
      setSelectedOrders(new Set());
    } else {
      setSelectedOrders(new Set(orders.map(o => o.id)));
    }
  };

  const handlePrintReceipt = () => {
    if (!selectedOrder) return;
    
    const printContent = `
      <div style="font-family: monospace; width: 80mm; margin: 0 auto; padding: 10px;">
        <h2 style="text-align: center; margin-bottom: 20px;">ADİSYON FİŞİ</h2>
        <div style="border-bottom: 1px dashed #000; margin-bottom: 10px;"></div>
        <p><strong>Sipariş No:</strong> ${selectedOrder.order_number}</p>
        <p><strong>Tarih:</strong> ${new Date(selectedOrder.created_at).toLocaleString('tr-TR')}</p>
        <p><strong>Durum:</strong> ${selectedOrder.status}</p>
        <div style="border-bottom: 1px dashed #000; margin: 10px 0;"></div>
        ${selectedOrder.items?.map(item => `
          <div style="display: flex; justify-content: space-between;">
            <span>${item.quantity}x ${item.product_name}</span>
            <span>${(item.unit_price * item.quantity).toFixed(2)} ₺</span>
          </div>
        `).join('') || ''}
        <div style="border-bottom: 1px dashed #000; margin: 10px 0;"></div>
        <div style="display: flex; justify-content: space-between; font-weight: bold;">
          <span>Ara Toplam:</span>
          <span>${selectedOrder.total_amount.toFixed(2)} ₺</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>KDV (%18):</span>
          <span>${selectedOrder.tax_amount.toFixed(2)} ₺</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 1.2em; margin-top: 10px;">
          <span>TOPLAM:</span>
          <span>${selectedOrder.final_amount.toFixed(2)} ₺</span>
        </div>
        ${selectedOrder.special_requests ? `
          <div style="border-top: 1px dashed #000; margin: 10px 0; padding-top: 10px;">
            <p><strong>Özel İstek:</strong> ${selectedOrder.special_requests}</p>
          </div>
        ` : ''}
        <div style="border-top: 1px dashed #000; margin: 20px 0; padding-top: 10px; text-align: center;">
          <p>Teşekkür ederiz!</p>
        </div>
      </div>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Ordexa Fişi - ${selectedOrder.order_number}</title>
            <style>
              body { margin: 0; padding: 20px; }
              @media print {
                body { margin: 0; padding: 0; }
              }
            </style>
          </head>
          <body>${printContent}</body>
        </html>
      `);
      printWindow.document.close();
      printWindow.print();
    }
  };

  // Calculate daily revenue and statistics
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayOrders = orders.filter(order => 
    order.status === ORDER_STATUSES.COMPLETED && 
    new Date(order.created_at) >= today
  );
  const dailyRevenue = todayOrders.reduce((sum, order) => sum + order.final_amount, 0);
  const dailyOrderCount = todayOrders.length;

  // Calculate best selling product
  const productSales: Record<string, { name: string; count: number; revenue: number }> = {};
  orders.forEach(order => {
    if (order.items) {
      order.items.forEach(item => {
        const productName = item.product_name || 'Unknown';
        if (!productSales[productName]) {
          productSales[productName] = { name: productName, count: 0, revenue: 0 };
        }
        productSales[productName].count += item.quantity;
        productSales[productName].revenue += item.unit_price * item.quantity;
      });
    }
  });

  const bestSellingProduct = Object.values(productSales).sort((a, b) => b.count - a.count)[0] || null;

  const getStatusColor = (status: string) => {
    switch (status) {
      case ORDER_STATUSES.COMPLETED:
        return 'bg-green-500';
      case ORDER_STATUSES.CANCELLED:
        return 'bg-red-500';
      case ORDER_STATUSES.READY:
        return 'bg-blue-500';
      case ORDER_STATUSES.PREPARING:
        return 'bg-yellow-500';
      case ORDER_STATUSES.CONFIRMED:
        return 'bg-purple-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getNextActions = (status: string) => {
    switch (status) {
      case ORDER_STATUSES.PENDING:
        return [
          { label: 'Onayla', status: ORDER_STATUSES.CONFIRMED, variant: 'default' as const, color: 'bg-primary' },
          { label: 'İptal', status: ORDER_STATUSES.CANCELLED, variant: 'destructive' as const, color: 'bg-destructive' },
        ];
      case ORDER_STATUSES.CONFIRMED:
        return [
          { label: 'Hazırlanıyor', status: ORDER_STATUSES.PREPARING, variant: 'default' as const, color: 'bg-yellow-500' },
          { label: 'İptal', status: ORDER_STATUSES.CANCELLED, variant: 'destructive' as const, color: 'bg-destructive' },
        ];
      case ORDER_STATUSES.PREPARING:
        return [
          { label: 'Hazır', status: ORDER_STATUSES.READY, variant: 'default' as const, color: 'bg-blue-500' },
          { label: 'İptal', status: ORDER_STATUSES.CANCELLED, variant: 'destructive' as const, color: 'bg-destructive' },
        ];
      case ORDER_STATUSES.READY:
        return [
          { label: 'Tamamlandı', status: ORDER_STATUSES.COMPLETED, variant: 'default' as const, color: 'bg-green-500' },
          { label: 'İptal', status: ORDER_STATUSES.CANCELLED, variant: 'destructive' as const, color: 'bg-destructive' },
        ];
      case ORDER_STATUSES.COMPLETED:
        return [];
      case ORDER_STATUSES.CANCELLED:
        return [];
      default:
        return [];
    }
  };

  if (!cafeId) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="max-w-md mx-auto">
          <CardContent className="pt-12 text-center">
            <div className="text-6xl mb-4">⚠️</div>
            <h3 className="text-xl font-semibold mb-2">Kafe Bilgisi Bulunamadı</h3>
            <p className="text-muted-foreground mb-4">Lütfen kafe slug ile giriş yapın veya super admin panelinden kafe seçin.</p>
            <Button onClick={() => router.push('/admin/login')}>
              Giriş Sayfasına Dön
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i}>
              <Skeleton className="h-32" />
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive">
        <CardHeader>
          <CardTitle className="text-destructive">Hata</CardTitle>
        </CardHeader>
        <CardContent>
          <p>{error}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6" style={{ overflowX: 'hidden' }}>
      <div>
        <h1 className="text-3xl font-bold">📋 Sipariş Yönetimi</h1>
        <p className="text-muted-foreground">Gelen siparişleri yönetin ve işleyin</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveTab('active')}
          className={`px-6 py-3 rounded-lg font-medium transition-all ${
            activeTab === 'active'
              ? 'bg-orange-500 text-white'
              : 'bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-200'
          }`}
        >
          Aktif Siparişler
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`px-6 py-3 rounded-lg font-medium transition-all ${
            activeTab === 'history'
              ? 'bg-orange-500 text-white'
              : 'bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-200'
          }`}
        >
          Geçmiş Siparişler
        </button>
      </div>

      {/* Dashboard Summary Cards - Only show on active tab */}
      {activeTab === 'active' && (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardHeader className="pb-2">
            <CardDescription className="text-green-700">Günlük Ciro</CardDescription>
            <CardTitle className="text-3xl font-bold text-green-700">{dailyRevenue.toFixed(2)} ₺</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-green-600">Bugün tamamlanan siparişler</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardHeader className="pb-2">
            <CardDescription className="text-blue-700">Tamamlanan Sipariş</CardDescription>
            <CardTitle className="text-3xl font-bold text-blue-700">{dailyOrderCount}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-blue-600">Bugün başarılı siparişler</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardHeader className="pb-2">
            <CardDescription className="text-purple-700">Aktif Siparişler</CardDescription>
            <CardTitle className="text-3xl font-bold text-purple-700">{orders.filter(o => o.status !== ORDER_STATUSES.COMPLETED && o.status !== ORDER_STATUSES.CANCELLED).length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-purple-600">Şu anki aktif siparişler</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardHeader className="pb-2">
            <CardDescription className="text-orange-700">En Çok Satan</CardDescription>
            <CardTitle className="text-xl font-bold text-orange-700 truncate">{bestSellingProduct?.name || 'Veri yok'}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-orange-600">{bestSellingProduct ? `${bestSellingProduct.count} adet satıldı` : 'Henüz satış yok'}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-pink-50 to-pink-100 border-pink-200">
          <CardHeader className="pb-2">
            <CardDescription className="text-pink-700">Müşteri Memnuniyeti</CardDescription>
            <CardTitle className="text-3xl font-bold text-pink-700">
              {averageRating.count > 0 ? `${averageRating.average.toFixed(1)} / 5` : '-'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-pink-600">
              {averageRating.count > 0 
                ? `${averageRating.count} değerlendirme` 
                : 'Henüz değerlendirme yok'}
            </p>
          </CardContent>
        </Card>
      </div>
      )}

      {/* Active Orders Section */}
      {activeTab === 'active' && (
      <>
      {/* Bugün Satılanlar */}
      <Card>
        <CardHeader>
          <CardTitle>📊 Bugün Satılanlar</CardTitle>
          <CardDescription>Ürün bazlı günlük satış detayları</CardDescription>
        </CardHeader>
        <CardContent>
          {dailyProductSales.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Bugün henüz satış yok
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ürün</TableHead>
                  <TableHead>Adet</TableHead>
                  <TableHead>Toplam Tutar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyProductSales.map((item, index) => (
                  <TableRow key={index}>
                    <TableCell className="font-medium">{item.productName}</TableCell>
                    <TableCell>{item.quantity} adet</TableCell>
                    <TableCell className="text-green-600 font-semibold">{item.totalAmount.toFixed(2)} ₺</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      </>
      )}

      {/* History Section */}
      {activeTab === 'history' && (
      <Card>
        <CardHeader>
          <CardTitle>📜 Geçmiş Siparişler</CardTitle>
          <CardDescription>Tamamlanmış ve iptal edilen siparişler</CardDescription>
        </CardHeader>
        <CardContent>
          {historyLoading ? (
            <div className="text-center py-8">
              <Skeleton className="h-8 w-full mb-4" />
              <Skeleton className="h-8 w-full mb-4" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : orderHistory.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Henüz geçmiş sipariş yok
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sipariş No</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead>Masa</TableHead>
                  <TableHead>Tutar</TableHead>
                  <TableHead>Durum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orderHistory.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">#{order.order_number}</TableCell>
                    <TableCell>{new Date(order.completed_at).toLocaleString('tr-TR')}</TableCell>
                    <TableCell>{order.table_id ? `Masa ${order.table_id.toString().slice(-4)}` : '-'}</TableCell>
                    <TableCell>{order.final_amount.toFixed(2)} ₺</TableCell>
                    <TableCell>
                      <Badge className={order.status === 'completed' ? 'bg-green-500' : 'bg-red-500'}>
                        {order.status === 'completed' ? 'Tamamlandı' : 'İptal'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      )}

      {/* Active Orders List - Only show on active tab */}
      {activeTab === 'active' && (
      <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Canlı Mutfak Paneli</h1>
          <p className="text-muted-foreground">Toplam {orders.length} aktif sipariş</p>
        </div>
        <div className="flex items-center gap-2">
          {selectedOrders.size > 0 && (
            <Button 
              variant="destructive" 
              onClick={handleBulkDeleteOrders}
              disabled={isDeletingBulk}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isDeletingBulk ? 'Siliniyor...' : `Seçilenleri Sil (${selectedOrders.size})`}
            </Button>
          )}
        </div>
      </div>

      {orders.length === 0 ? (
        <Card className="max-w-md mx-auto">
          <CardContent className="pt-12 text-center">
            <div className="text-6xl mb-4">🔔</div>
            <h3 className="text-xl font-semibold mb-2">Henüz yeni bir sipariş gelmedi</h3>
            <p className="text-muted-foreground">Siparişler anlık olarak burada belirecektir</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {orders.map((order) => (
            <Card key={order.id} className={`overflow-hidden ${selectedOrders.has(order.id) ? 'ring-2 ring-blue-500' : ''}`}>
              <CardHeader className={`${getStatusColor(order.status)} text-white`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedOrders.has(order.id)}
                      onChange={() => toggleOrderSelection(order.id)}
                      className="w-4 h-4 rounded border-gray-300 cursor-pointer"
                    />
                    <div>
                      <CardTitle className="text-white">Sipariş #{order.order_number}</CardTitle>
                      <CardDescription className="text-white/80">
                        {new Date(order.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                      </CardDescription>
                    </div>
                  </div>
                  <Badge className="bg-white text-black">
                    {order.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="space-y-3 mb-6">
                  {order.items && order.items.map((item, index) => (
                    <div key={index} className="flex justify-between items-center">
                      <span className="text-sm">
                        <span className="font-medium">{item.quantity}x</span> {item.product_name}
                      </span>
                      <span className="text-sm font-medium">
                        {(item.unit_price * item.quantity).toFixed(2)} ₺
                      </span>
                    </div>
                  ))}
                </div>
                
                <div className="border-t pt-4 mb-6">
                  <div className="flex justify-between text-lg font-bold">
                    <span>Toplam</span>
                    <span className="text-primary">{order.final_amount.toFixed(2)} ₺</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-4">
                  {getNextActions(order.status).map((action) => (
                    <Button
                      key={action.status}
                      onClick={() => handleStatusUpdate(order.id, action.status)}
                      disabled={updatingOrderId === order.id}
                      variant={action.variant}
                      className="flex-1"
                    >
                      {updatingOrderId === order.id ? '...' : action.label}
                    </Button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-4 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedOrder(order);
                      setReceiptModalOpen(true);
                    }}
                    className="flex-1"
                  >
                    🧾 Fiş
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedOrder(order);
                      setTableChangeModalOpen(true);
                    }}
                    className="flex-1"
                  >
                    🔄 Masa Değiştir
                  </Button>
                  {order.status !== ORDER_STATUSES.COMPLETED && (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => {
                        setSelectedOrder(order);
                        setPaymentModalOpen(true);
                      }}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      💰 Ödeme Al
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Receipt Modal */}
      <Dialog open={receiptModalOpen} onOpenChange={setReceiptModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ordexa Fişi</DialogTitle>
            <DialogDescription>Sipariş #{selectedOrder?.order_number}</DialogDescription>
          </DialogHeader>
          {selectedOrder && (
            <div className="font-mono text-sm space-y-2 bg-gray-50 p-4 rounded-lg">
              <div className="border-b border-dashed pb-2 mb-2">
                <p><strong>Sipariş No:</strong> {selectedOrder.order_number}</p>
                <p><strong>Tarih:</strong> {new Date(selectedOrder.created_at).toLocaleString('tr-TR')}</p>
                <p><strong>Saat:</strong> {new Date(selectedOrder.created_at).toLocaleTimeString('tr-TR')}</p>
                <p><strong>Masa:</strong> {selectedOrder.table_id ? `Masa ${selectedOrder.table_id.toString().slice(-4)}` : 'Belirtilmemiş'}</p>
                <p><strong>Durum:</strong> {selectedOrder.status}</p>
              </div>
              {selectedOrder.items?.map((item, index) => (
                <div key={index} className="flex justify-between">
                  <span>{item.quantity}x {item.product_name}</span>
                  <span>{(item.unit_price * item.quantity).toFixed(2)} ₺</span>
                </div>
              ))}
              <div className="border-t border-dashed pt-2 mt-2">
                <div className="flex justify-between font-bold">
                  <span>Ara Toplam:</span>
                  <span>{selectedOrder.total_amount.toFixed(2)} ₺</span>
                </div>
                <div className="flex justify-between">
                  <span>KDV (%18):</span>
                  <span>{selectedOrder.tax_amount.toFixed(2)} ₺</span>
                </div>
                <div className="flex justify-between font-bold text-lg mt-2">
                  <span>TOPLAM:</span>
                  <span>{selectedOrder.final_amount.toFixed(2)} ₺</span>
                </div>
              </div>
              {selectedOrder.special_requests && (
                <div className="border-t border-dashed pt-2 mt-2">
                  <p><strong>Özel İstek:</strong> {selectedOrder.special_requests}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={handlePrintReceipt}>🖨️ Yazdır</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Table Change Modal */}
      <Dialog open={tableChangeModalOpen} onOpenChange={setTableChangeModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Masa Değiştir</DialogTitle>
            <DialogDescription>Sipariş #{selectedOrder?.order_number} için yeni masa seçin</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Yeni Masa</Label>
              <Select value={newTableId || ''} onValueChange={setNewTableId}>
                <SelectTrigger>
                  <SelectValue placeholder="Masa seçin" />
                </SelectTrigger>
                <SelectContent>
                  {tables.map((table) => (
                    <SelectItem key={table.id} value={table.id}>
                      {table.name || table.table_number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTableChangeModalOpen(false)}>
              İptal
            </Button>
            <Button onClick={handleTableChange}>Değiştir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Modal */}
      <Dialog open={paymentModalOpen} onOpenChange={setPaymentModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ödeme Al / Hesabı Kapat</DialogTitle>
            <DialogDescription>
              Sipariş #{selectedOrder?.order_number} - {selectedOrder?.final_amount.toFixed(2)} ₺
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Ödeme Yöntemi</Label>
              <Select value={paymentMethod} onValueChange={(value: 'cash' | 'card') => setPaymentMethod(value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">💵 Nakit</SelectItem>
                  <SelectItem value="card">💳 Kredi Kartı</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="bg-blue-50 p-4 rounded-lg">
              <p className="text-sm text-blue-700">
                <strong>Toplam Tutar:</strong> {selectedOrder?.final_amount.toFixed(2)} ₺
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentModalOpen(false)}>
              İptal
            </Button>
            <Button 
              onClick={handlePayment}
              disabled={updatingOrderId === selectedOrder?.id}
              className="bg-green-600 hover:bg-green-700"
            >
              {updatingOrderId === selectedOrder?.id ? 'İşleniyor...' : 'Ödeme Al ve Kapat'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
    )}
    </div>
  );

  {/* Sticky Bottom Navigation for Mobile */}
  <div className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg md:hidden z-50">
    <div className="flex justify-around py-3">
      <button
        onClick={() => router.push(`/admin/orders?cafe_id=${cafeId}`)}
        className="flex flex-col items-center gap-1 text-sm text-primary"
      >
        <span className="text-xl">📋</span>
        <span>Siparişler</span>
      </button>
      <button
        onClick={() => router.push(`/admin/tables?cafe_id=${cafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">🪑</span>
        <span>Masalar</span>
      </button>
      <button
        onClick={() => router.push(`/admin/kitchen?cafe_id=${cafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">🍳</span>
        <span>Mutfak</span>
      </button>
      <button
        onClick={() => router.push(`/admin/bar?cafe_id=${cafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">🍺</span>
        <span>Bar</span>
      </button>
      <button
        onClick={() => router.push(`/admin/analytics?cafe_id=${cafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">📊</span>
        <span>Analitik</span>
      </button>
    </div>
  </div>
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div>Yükleniyor...</div>}>
      <AdminOrdersContent />
    </Suspense>
  );
}
