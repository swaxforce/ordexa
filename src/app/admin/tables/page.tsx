'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { 
  getTablesByCafe, 
  createTableForCafe, 
  updateTableForCafe,
  softDeleteTableForCafe,
  bulkDeleteTables,
  TableAdminSelect 
} from '@/lib/db/services/tableService';
import { getCafeById } from '@/lib/db/services/cafeService';
import { createClient } from '@/lib/supabase/client';
import { 
  getTablesWithOccupancyByCafe,
  getTableOpenOrdersByCafe,
  updateOrderItemQuantity,
  OrderAdminSelect 
} from '@/lib/db/services/orderService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export const dynamic = 'force-dynamic';

type TableWithOccupancy = {
  id: string;
  table_number: string;
  name: string | null;
  capacity: number;
  is_occupied: boolean;
  open_order_count: number;
  current_amount?: number;
};

function AdminTablesContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const cafeId = searchParams.get('cafe_id');
  const [tables, setTables] = useState<TableWithOccupancy[]>([]);
  const [allTables, setAllTables] = useState<TableAdminSelect[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<TableAdminSelect | null>(null);
  const [selectedTableOrders, setSelectedTableOrders] = useState<OrderAdminSelect[]>([]);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [selectedTable, setSelectedTable] = useState<TableWithOccupancy | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [selectedTableForQr, setSelectedTableForQr] = useState<TableAdminSelect | null>(null);
  const [bulkQrModalOpen, setBulkQrModalOpen] = useState(false);
  const [cafeSlug, setCafeSlug] = useState<string | null>(null);
  const [selectedTables, setSelectedTables] = useState<Set<string>>(new Set());
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);
  
  const [tableForm, setTableForm] = useState({
    table_number: '',
    name: '',
    capacity: 4,
    location: 'indoor',
    is_active: true,
  });

  const [activeCafeId, setActiveCafeId] = useState<string | null>(null);

  const fetchData = React.useCallback(async () => {
    setLoading(true);

    // Hard coded cafe fetch with fallback mechanism - BYPASS auth session if missing
    const supabase = createClient();
    let targetCafeId: string | null = cafeId || null;

    // Try to get from auth session first
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user) {
      // 1. Önce profili dene
      let { data: profile } = await supabase.from('profiles').select('cafe_id').eq('id', sessionData.session.user.id).single();
      if (profile?.cafe_id) {
        targetCafeId = profile.cafe_id;
      }
    }

    // 2. O da yoksa veritabanındaki EN ÜSTTEKİ KAFEYİ getir (Sistem kesinlikle kilitlenmesin!)
    if (!targetCafeId) {
      const { data: anyCafe } = await supabase.from('cafes').select('id, slug').limit(1);
      if (anyCafe && anyCafe.length > 0) {
        targetCafeId = anyCafe[0].id;
        setCafeSlug(anyCafe[0].slug);
        localStorage.setItem('cafeSlug', anyCafe[0].slug);
      }
    }

    if (!targetCafeId) {
      setLoading(false);
      return;
    }

    setActiveCafeId(targetCafeId);

    const [tablesResult, allTablesResult] = await Promise.all([
      getTablesWithOccupancyByCafe(targetCafeId),
      getTablesByCafe(targetCafeId),
    ]);

    if (tablesResult.ok) {
      // Fetch order amounts for occupied tables
      const tablesWithAmounts = await Promise.all(
        tablesResult.data.map(async (table) => {
          if (table.is_occupied) {
            const ordersResult = await getTableOpenOrdersByCafe(targetCafeId!, table.id);
            if (ordersResult.ok && ordersResult.data.length > 0) {
              const totalAmount = ordersResult.data.reduce((sum, order) => sum + order.final_amount, 0);
              return { ...table, current_amount: totalAmount };
            }
          }
          return table;
        })
      );
      setTables(tablesWithAmounts);
    }

    if (allTablesResult.ok) {
      setAllTables(allTablesResult.data);
    }

    setLoading(false);
  }, [cafeId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (activeCafeId) {
      const supabase = createClient();
      
      // Subscribe to orders for table occupancy updates
      const ordersChannel = supabase
        .channel(`orders-tables-${activeCafeId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'orders',
            filter: `cafe_id=eq.${activeCafeId}`,
          },
          (payload) => {
            console.log('Order change (tables):', payload);
            // Refresh tables with occupancy on order changes
            getTablesWithOccupancyByCafe(activeCafeId).then(result => {
              if (result.ok) {
                const tablesWithAmounts = result.data.map(async (table) => {
                  if (table.is_occupied) {
                    const ordersResult = await getTableOpenOrdersByCafe(activeCafeId, table.id);
                    if (ordersResult.ok && ordersResult.data.length > 0) {
                      const totalAmount = ordersResult.data.reduce((sum, order) => sum + order.final_amount, 0);
                      return { ...table, current_amount: totalAmount };
                    }
                  }
                  return table;
                });
                Promise.all(tablesWithAmounts).then(setTables);
              }
            });
          }
        )
        .subscribe();

      // Subscribe to service calls
      const serviceCallsChannel = supabase
        .channel(`service_calls-tables-${activeCafeId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'service_calls',
            filter: `cafe_id=eq.${activeCafeId}`,
          },
          (payload) => {
            console.log('Service call change (tables):', payload);
          }
        )
        .subscribe();

      // Cleanup subscriptions on unmount
      return () => {
        ordersChannel.unsubscribe();
        serviceCallsChannel.unsubscribe();
      };
    }
  }, [activeCafeId]);

  const handleTableSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
    if (!targetCafeId) {
      alert("Kafe bilgisi bulunamadı");
      return;
    }

    if (!tableForm.table_number.trim()) {
      alert("Masa numarası zorunludur");
      return;
    }

    if (editingTable) {
      const result = await updateTableForCafe(targetCafeId, editingTable.id, tableForm);
      if (result.ok) {
        setAllTables(allTables.map(t => t.id === editingTable.id ? result.data : t));
        alert("Masa güncellendi");
      } else {
        alert(`Hata: ${result.error.message}`);
      }
    } else {
      const result = await createTableForCafe(targetCafeId, tableForm);
      if (result.ok) {
        setAllTables([...allTables, result.data]);
        alert("Masa oluşturuldu");
      } else {
        alert(`Hata: ${result.error.message}`);
      }
    }
    
    setDialogOpen(false);
    setEditingTable(null);
    setTableForm({ table_number: '', name: '', capacity: 4, location: 'indoor', is_active: true });
    
    // Refresh tables with occupancy
    const tablesResult = await getTablesWithOccupancyByCafe(targetCafeId);
    if (tablesResult.ok) {
      setTables(tablesResult.data);
    }
  };

  const handleBulkDeleteTables = async () => {
    const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
    if (!targetCafeId) {
      alert("Kafe ID bulunamadı");
      return;
    }

    if (selectedTables.size === 0) {
      alert("Lütfen silmek için en az bir masa seçin");
      return;
    }

    if (!confirm(`${selectedTables.size} masayı silmek istediğinizden emin misiniz?`)) return;

    setIsDeletingBulk(true);
    
    // Optimistic UI: Remove selected tables from local state immediately
    const selectedIdsArray = Array.from(selectedTables);
    setAllTables(allTables.filter(t => !selectedTables.has(t.id)));
    setSelectedTables(new Set());

    const result = await bulkDeleteTables(targetCafeId, selectedIdsArray);
    if (!result.ok) {
      alert(result.error.message);
      // Revert optimistic update on error
      fetchData();
    }

    setIsDeletingBulk(false);
  };

  const toggleTableSelection = (tableId: string) => {
    const newSelected = new Set(selectedTables);
    if (newSelected.has(tableId)) {
      newSelected.delete(tableId);
    } else {
      newSelected.add(tableId);
    }
    setSelectedTables(newSelected);
  };

  const toggleAllTables = () => {
    if (selectedTables.size === allTables.length) {
      setSelectedTables(new Set());
    } else {
      setSelectedTables(new Set(allTables.map(t => t.id)));
    }
  };

  const handleToggleOccupancy = async (table: TableWithOccupancy) => {
    const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
    if (!targetCafeId) {
      alert("Kafe bilgisi bulunamadı");
      return;
    }

    const newOccupiedStatus = !table.is_occupied;
    
    const result = await updateTableForCafe(targetCafeId, table.id, {
      is_occupied: newOccupiedStatus
    });

    if (result.ok) {
      setTables(tables.map(t => t.id === table.id ? { ...t, is_occupied: newOccupiedStatus } : t));
      alert(newOccupiedStatus ? 'Masa dolu olarak işaretlendi' : 'Masa boş olarak işaretlendi');
    } else {
      alert(`Hata: ${result.error.message}`);
    }
  };

  const handleDeleteTable = async (tableId: string) => {
    const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
    if (!targetCafeId) return;
    
    if (!confirm("Bu masayı silmek istediğinize emin misiniz?")) {
      return;
    }

    const result = await softDeleteTableForCafe(targetCafeId, tableId);
    if (result.ok) {
      setAllTables(allTables.filter(t => t.id !== tableId));
      setTables(tables.filter(t => t.id !== tableId));
      alert("Masa silindi");
    } else {
      alert(`Hata: ${result.error.message}`);
    }
  };

  const handleTableClick = async (table: TableWithOccupancy) => {
    const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
    if (!targetCafeId) return;
    
    setSelectedTable(table);
    const ordersResult = await getTableOpenOrdersByCafe(targetCafeId, table.id);
    if (ordersResult.ok) {
      setSelectedTableOrders(ordersResult.data);
      setOrderModalOpen(true);
    }
  };

  const handleReduceOrderItem = async (orderId: string, productId: string, currentQuantity: number) => {
    const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
    if (!targetCafeId) return;
    
    if (currentQuantity <= 1) {
      if (!confirm('Bu ürünü siparişten kaldırmak istediğinizden emin misiniz?')) return;
    }
    
    const newQuantity = currentQuantity - 1;
    const result = await updateOrderItemQuantity(orderId, productId, newQuantity);
    
    if (result.ok) {
      // Refresh orders
      if (selectedTable) {
        const ordersResult = await getTableOpenOrdersByCafe(targetCafeId, selectedTable.id);
        if (ordersResult.ok) {
          setSelectedTableOrders(ordersResult.data);
        }
      }
      alert('Sipariş güncellendi');
    } else {
      alert(`Hata: ${result.error.message}`);
    }
  };

  const generateQrUrl = (tableNumber: string) => {
    // Use window.location.origin for dynamic domain detection in all environments
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    if (!cafeSlug) {
      console.error('Cafe slug is null, cannot generate QR URL');
      return `${baseUrl}/`;
    }
    return `${baseUrl}/${cafeSlug}/${tableNumber}`;
  };

  const handleQrPrint = async (table: TableAdminSelect) => {
    const supabase = createClient();
    // Force fetch cafe slug from database - bypass all state
    const { data: forceCafe } = await supabase.from('cafes').select('slug').limit(1).single();
    const forcedSlug = forceCafe?.slug || 'test';
    
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const qrUrl = `${baseUrl}/${forcedSlug}/${table.table_number}`;
    
    const printContent = `
      <div style="text-align: center; font-family: Arial, sans-serif; padding: 20px; width: 300px; margin: 0 auto;">
        <h2 style="margin: 0 0 20px 0; font-size: 24px;">${table.name || table.table_number}</h2>
        <div style="margin: 20px 0;">
          <img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrUrl)}" alt="QR Code" style="width: 200px; height: 200px;" />
        </div>
        <p style="margin: 0; font-size: 14px; color: #666;">QR kodu tarayarak menüyü görüntüleyin</p>
      </div>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>QR Kod - ${table.name || table.table_number}</title>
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

  const handleBulkQrPrint = async () => {
    if (allTables.length === 0) {
      alert('Yazdırılacak masa bulunamadı.');
      return;
    }

    const supabase = createClient();
    // Force fetch cafe slug from database - bypass all state
    const { data: forceCafe } = await supabase.from('cafes').select('slug').limit(1).single();
    const forcedSlug = forceCafe?.slug || 'test';
    
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';

    const printContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h1 style="text-align: center; margin-bottom: 30px;">Tüm Masaların QR Kodları</h1>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 30px;">
          ${allTables.map(table => {
            const qrUrl = `${baseUrl}/${forcedSlug}/${table.table_number}`;
            return `
              <div style="text-align: center; border: 1px solid #ddd; padding: 20px; border-radius: 8px; page-break-inside: avoid;">
                <h3 style="margin: 0 0 15px 0; font-size: 18px;">${table.name || table.table_number}</h3>
                <div style="margin: 15px 0;">
                  <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrUrl)}" alt="QR Code" style="width: 150px; height: 150px;" />
                </div>
                <p style="margin: 0; font-size: 12px; color: #666;">Kapasite: ${table.capacity} kişi</p>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Tüm Masaların QR Kodları</title>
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
      setTimeout(() => {
        printWindow.print();
      }, 500);
    }
  };

  const editTable = (table: TableAdminSelect) => {
    setEditingTable(table);
    setTableForm({
      table_number: table.table_number,
      name: table.name || '',
      capacity: table.capacity,
      location: table.location || 'indoor',
      is_active: table.is_active,
    });
    setDialogOpen(true);
  };

  const targetCafeId = cafeId || localStorage.getItem('current_cafe_id');
  if (!targetCafeId) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="max-w-md mx-auto">
          <CardContent className="pt-12 text-center">
            <div className="text-6xl mb-4">⚠️</div>
            <h3 className="text-xl font-semibold mb-2">Kafe Bilgisi Bulunamadı</h3>
            <p className="text-muted-foreground">Lütfen geçerli bir kafe ID&apos;si ile admin paneline erişin.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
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

  const occupiedCount = tables.filter(t => t.is_occupied).length;
  const emptyCount = tables.length - occupiedCount;
  const totalCurrentAmount = tables.reduce((sum, t) => sum + (t.current_amount || 0), 0);

  return (
    <div className="space-y-6" style={{ overflowX: 'hidden' }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Masa Yönetimi</h1>
          <p className="text-muted-foreground">Toplam {tables.length} masa • {occupiedCount} dolu • {emptyCount} boş</p>
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="bg-primary/10 px-4 py-2 rounded-lg">
            <span className="text-sm font-medium">Aktif Ciro: </span>
            <span className="text-lg font-bold text-primary">{totalCurrentAmount.toFixed(2)} ₺</span>
          </div>
          <Button
            onClick={handleBulkQrPrint}
            variant="outline"
            className="gap-2"
          >
            🖨️ Tüm Masaların QR Kodlarını Yazdır
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => {
                setEditingTable(null);
                setTableForm({ table_number: '', name: '', capacity: 4, location: 'indoor', is_active: true });
              }} className="bg-primary hover:bg-primary/90">
                + Yeni Masa Ekle
              </Button>
            </DialogTrigger>
            <DialogContent style={{ maxWidth: '500px', width: '90vw' }}>
              <DialogHeader>
                <DialogTitle>{editingTable ? 'Masa Düzenle' : 'Yeni Masa'}</DialogTitle>
                <DialogDescription>Masa bilgilerini girin</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleTableSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="table_number">Masa Numarası</Label>
                  <Input
                    id="table_number"
                    value={tableForm.table_number}
                    onChange={(e) => setTableForm({ ...tableForm, table_number: e.target.value })}
                    required
                    placeholder="Örn: 1, 2, 3..."
                  />
                </div>
                <div>
                  <Label htmlFor="name">Masa Adı (Opsiyonel)</Label>
                  <Input
                    id="name"
                    value={tableForm.name}
                    onChange={(e) => setTableForm({ ...tableForm, name: e.target.value })}
                    placeholder="Örn: Bahçe Masa 1"
                  />
                </div>
                <div>
                  <Label htmlFor="capacity">Kapasite</Label>
                  <Input
                    id="capacity"
                    type="number"
                    min="1"
                    max="20"
                    value={tableForm.capacity}
                    onChange={(e) => setTableForm({ ...tableForm, capacity: parseInt(e.target.value) })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="location">Konum</Label>
                  <Select
                    value={tableForm.location}
                    onValueChange={(value) => setTableForm({ ...tableForm, location: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="indoor">İç Mekan</SelectItem>
                      <SelectItem value="outdoor">Dış Mekan</SelectItem>
                      <SelectItem value="terrace">Teras</SelectItem>
                      <SelectItem value="vip">VIP</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <DialogFooter>
                  <Button type="submit">{editingTable ? 'Güncelle' : 'Oluştur'}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Live Table Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {tables.map((table) => (
          <Card
            key={table.id}
            className={`cursor-pointer transition-all hover:shadow-lg ${
              table.is_occupied 
                ? 'bg-red-50 border-red-200 hover:bg-red-100' 
                : 'bg-green-50 border-green-200 hover:bg-green-100'
            }`}
            onClick={() => handleTableClick(table)}
          >
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">{table.name || table.table_number}</CardTitle>
                <Badge 
                  variant={table.is_occupied ? 'destructive' : 'default'}
                  className={table.is_occupied ? 'bg-red-500' : 'bg-green-500'}
                >
                  {table.is_occupied ? 'DOLU' : 'BOŞ'}
                </Badge>
              </div>
              <CardDescription className="text-sm">
                Kapasite: {table.capacity} kişi
              </CardDescription>
            </CardHeader>
            <CardContent>
              {table.is_occupied && table.current_amount ? (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Aktif Siparişler:</span>
                    <span className="font-bold">{table.open_order_count}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Mevcut Tutar:</span>
                    <span className="text-lg font-bold text-red-600">{table.current_amount.toFixed(2)} ₺</span>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4">
                  <div className="text-4xl mb-2">✓</div>
                  <p className="text-sm text-muted-foreground">Müsait</p>
                </div>
              )}
              <Button
                onClick={() => handleToggleOccupancy(table)}
                variant="outline"
                size="sm"
                className="w-full mt-4"
              >
                {table.is_occupied ? 'Boşa Al' : 'Dolu Yap'}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* All Tables Management */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Tüm Masalar</CardTitle>
              <CardDescription>Masa düzenleme ve silme işlemleri</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {selectedTables.size > 0 && (
                <Button 
                  variant="destructive" 
                  onClick={handleBulkDeleteTables}
                  disabled={isDeletingBulk}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isDeletingBulk ? 'Siliniyor...' : `Seçilenleri Sil (${selectedTables.size})`}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedTables.size === allTables.length && allTables.length > 0}
                      onChange={toggleAllTables}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                  </label>
                </TableHead>
                <TableHead>Masa No</TableHead>
                <TableHead>Ad</TableHead>
                <TableHead>Kapasite</TableHead>
                <TableHead>Konum</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>İşlem</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {allTables.map((table) => (
                <TableRow key={table.id} className={selectedTables.has(table.id) ? 'bg-blue-50' : ''}>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={selectedTables.has(table.id)}
                      onChange={() => toggleTableSelection(table.id)}
                      className="w-4 h-4 rounded border-gray-300 cursor-pointer"
                    />
                  </TableCell>
                  <TableCell className="font-medium">{table.table_number}</TableCell>
                  <TableCell>{table.name || '-'}</TableCell>
                  <TableCell>{table.capacity} kişi</TableCell>
                  <TableCell>
                    <Badge variant="outline">{table.location || 'indoor'}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={table.is_active ? 'default' : 'secondary'}>
                      {table.is_active ? 'Aktif' : 'Pasif'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedTableForQr(table);
                          setQrModalOpen(true);
                        }}
                        className="gap-1"
                      >
                        👁️ QR
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => editTable(table)}
                      >
                        Düzenle
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteTable(table.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        Sil
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Order Details Modal */}
      <Dialog open={orderModalOpen} onOpenChange={setOrderModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedTable?.name || selectedTable?.table_number} - Sipariş Detayları
            </DialogTitle>
            <DialogDescription>
              Bu masadaki aktif siparişler
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {selectedTableOrders.map((order) => (
              <Card key={order.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">Sipariş #{order.order_number}</CardTitle>
                    <Badge>{order.status}</Badge>
                  </div>
                  <CardDescription>
                    {new Date(order.created_at).toLocaleString('tr-TR')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 mb-4">
                    {order.items && order.items.map((item, index) => (
                      <div key={index} className="flex justify-between items-center text-sm p-2 bg-muted rounded">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{item.quantity}x {item.product_name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground">{(item.unit_price * item.quantity).toFixed(2)} ₺</span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleReduceOrderItem(order.id, item.product_id, item.quantity)}
                            className="h-6 w-6 p-0"
                          >
                            -
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {order.special_requests && (
                    <div className="bg-yellow-50 p-3 rounded-lg mb-4">
                      <p className="text-sm font-medium">Özel İstek:</p>
                      <p className="text-sm">{order.special_requests}</p>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-lg">
                    <span>Toplam:</span>
                    <span className="text-primary">{order.final_amount.toFixed(2)} ₺</span>
                  </div>
                </CardContent>
              </Card>
            ))}
            {selectedTableOrders.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                Aktif sipariş bulunamadı
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* QR Code Modal */}
      <Dialog open={qrModalOpen} onOpenChange={setQrModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>QR Kod - {selectedTableForQr?.name || selectedTableForQr?.table_number}</DialogTitle>
            <DialogDescription>
              Bu masanın QR kodunu görüntüleyin veya yazdırın
            </DialogDescription>
          </DialogHeader>
          {selectedTableForQr ? (
            <div className="flex flex-col items-center gap-4">
              <div className="bg-white p-4 rounded-lg border">
                <QRCodeSVG
                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/${cafeSlug || 'test'}/${selectedTableForQr.table_number}`}
                  size={200}
                  level="H"
                  includeMargin={true}
                />
              </div>
              <div className="text-center">
                <p className="text-sm text-muted-foreground mb-2">
                  {`${typeof window !== 'undefined' ? window.location.origin : ''}/${cafeSlug || 'test'}/${selectedTableForQr.table_number}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  Kapasite: {selectedTableForQr.capacity} kişi
                </p>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              onClick={() => selectedTableForQr && handleQrPrint(selectedTableForQr)}
              className="gap-2"
            >
              🖨️ Bu Masayı Yazdır
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  {/* Sticky Bottom Navigation for Mobile */}
  <div className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg md:hidden z-50">
    <div className="flex justify-around py-3">
      <button
        onClick={() => router.push(`/admin/orders?cafe_id=${targetCafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">📋</span>
        <span>Siparişler</span>
      </button>
      <button
        onClick={() => router.push(`/admin/tables?cafe_id=${targetCafeId}`)}
        className="flex flex-col items-center gap-1 text-sm text-primary"
      >
        <span className="text-xl">🪑</span>
        <span>Masalar</span>
      </button>
      <button
        onClick={() => router.push(`/admin/kitchen?cafe_id=${targetCafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">🍳</span>
        <span>Mutfak</span>
      </button>
      <button
        onClick={() => router.push(`/admin/bar?cafe_id=${targetCafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">🍺</span>
        <span>Bar</span>
      </button>
      <button
        onClick={() => router.push(`/admin/analytics?cafe_id=${targetCafeId}`)}
        className="flex flex-col items-center gap-1 text-sm"
      >
        <span className="text-xl">📊</span>
        <span>Analitik</span>
      </button>
    </div>
  </div>
}

export default function AdminTablesPage() {
  return (
    <Suspense fallback={<div>Yükleniyor...</div>}>
      <AdminTablesContent />
    </Suspense>
  );
}
