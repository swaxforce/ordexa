'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { getProductsByCafe } from '@/lib/db/services/productService';
import { getClosedOrders, getMonthlyRevenueByCafe } from '@/lib/db/services/orderService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useBranchRealtime } from '@/hooks/useBranchRealtime';

export const dynamic = 'force-dynamic';

interface ProductSales {
  productId: string;
  productName: string;
  totalQuantity: number;
  totalAmount: number;
  department: string;
  /** null: bu ürünün stoğu takip edilmiyor */
  stockQuantity: number | null;
  minStockThreshold: number;
  icon: string;
}

interface AnalyticsData {
  topSelling: ProductSales[];
  leastSelling: ProductSales[];
  lowStock: ProductSales[];
  recommendations: ProductSales[];
}

function AnalyticsContent() {
  const searchParams = useSearchParams();
  const branchId = searchParams.get('branch_id');
  
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [monthlyRevenue, setMonthlyRevenue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    if (!branchId) {
      setLoading(false);
      setError("Kafe bilgisi bulunamadı");
      return;
    }

    setError(null);
    try {
      const [productsResult, ordersResult, revenueResult] = await Promise.all([
        getProductsByCafe(branchId),
        getClosedOrders(branchId, { limit: 1000 }),
        getMonthlyRevenueByCafe(branchId, 12),
      ]);
      
      if (!productsResult.ok) {
        throw new Error(productsResult.error.message);
      }
      
      if (!ordersResult.ok) {
        throw new Error(ordersResult.error.message);
      }

      if (revenueResult.ok) {
        setMonthlyRevenue(revenueResult.data);
      }

      const products = productsResult.data;
      const orders = ordersResult.data.filter((order) => order.status === 'completed');

      // Calculate product sales
      const productSalesMap = new Map<string, ProductSales>();
      
      products.forEach((product: any) => {
        productSalesMap.set(product.id, {
          productId: product.id,
          productName: product.name,
          totalQuantity: 0,
          totalAmount: 0,
          department: product.department || 'kitchen',
          stockQuantity: product.stock,
          minStockThreshold: product.min_stock_threshold || 10,
          icon: product.icon || '🍽️',
        });
      });

      orders.forEach((order: any) => {
        if (order.items) {
          order.items.forEach((item: any) => {
            const existing = productSalesMap.get(item.product_id);
            if (existing) {
              existing.totalQuantity += item.quantity;
              existing.totalAmount += item.total_price;
            }
          });
        }
      });

      const allSales = Array.from(productSalesMap.values());

      // Sort by quantity
      const sortedByQuantity = [...allSales].sort((a, b) => b.totalQuantity - a.totalQuantity);
      
      // Top 10 selling
      const topSelling = sortedByQuantity.filter(p => p.totalQuantity > 0).slice(0, 10);
      
      // Bottom 10 selling (with at least 1 sale)
      const leastSelling = sortedByQuantity
        .filter(p => p.totalQuantity > 0)
        .reverse()
        .slice(0, 10);
      
      // Low stock
      const lowStock = allSales.filter(p => p.stockQuantity !== null && p.stockQuantity <= p.minStockThreshold);
      
      // Recommendations (high selling but low stock)
      const recommendations = allSales.filter(p => 
        p.totalQuantity > 0 && p.stockQuantity !== null && p.stockQuantity <= p.minStockThreshold * 2
      ).sort((a, b) => b.totalQuantity - a.totalQuantity).slice(0, 10);

      setAnalytics({
        topSelling,
        leastSelling,
        lowStock,
        recommendations,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bir hata oluştu');
    }
    
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [branchId]);

  useBranchRealtime(branchId, ['products'], () => fetchData());

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <Skeleton className="h-48" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8" style={{ overflowX: 'hidden' }}>
      <div className="mb-8">
        <h1 className="text-3xl font-bold">📊 Analitik Raporlama</h1>
        <p className="text-muted-foreground">Satış verileri, stok durumu ve öneriler</p>
      </div>

      {/* 2 Sütunlu Grid Başlangıcı */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        
        {/* En Çok Satan Ürünler */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">🔥 En Çok Satan Ürünler</CardTitle>
            <CardDescription>Toplam satış adetine göre sıralama</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ürün</TableHead>
                  <TableHead>Adet</TableHead>
                  <TableHead>Tutar</TableHead>
                  <TableHead>Departman</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics?.topSelling.map((product, index) => (
                  <TableRow key={product.productId}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">#{index + 1}</Badge>
                        {product.productName}
                      </div>
                    </TableCell>
                    <TableCell>{product.totalQuantity}</TableCell>
                    <TableCell className="text-green-600 font-semibold">{product.totalAmount.toFixed(2)} ₺</TableCell>
                    <TableCell>
                      <Badge variant={product.department === 'kitchen' ? 'default' : 'secondary'}>
                        {product.department === 'kitchen' ? '🍳 Mutfak' : '🍺 Bar'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* En Az Satan Ürünler */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">📉 En Az Satan Ürünler</CardTitle>
            <CardDescription>Satış performansı düşük ürünler</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ürün</TableHead>
                  <TableHead>Adet</TableHead>
                  <TableHead>Tutar</TableHead>
                  <TableHead>Departman</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!analytics?.leastSelling || analytics.leastSelling.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">Veri bulunmadı</TableCell>
                  </TableRow>
                ) : (
                  analytics.leastSelling.map((product) => (
                    <TableRow key={product.productId}>
                      <TableCell className="font-medium">{product.productName}</TableCell>
                      <TableCell>{product.totalQuantity}</TableCell>
                      <TableCell className="text-muted-foreground">{product.totalAmount.toFixed(2)} ₺</TableCell>
                      <TableCell>
                        <Badge variant={product.department === 'kitchen' ? 'default' : 'secondary'}>
                          {product.department === 'kitchen' ? '🍳 Mutfak' : '🍺 Bar'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Anlık Stok & Ürün Takip Paneli */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">📦 Anlık Stok & Ürün Takip Paneli</CardTitle>
            <CardDescription>Stok durumu ve ürün bilgileri</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>İkon</TableHead>
                  <TableHead>Ürün</TableHead>
                  <TableHead>Stok</TableHead>
                  <TableHead>Departman</TableHead>
                  <TableHead>Durum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!analytics?.lowStock || analytics.lowStock.length === 0) && (!analytics?.recommendations || analytics.recommendations.length === 0) ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">Stok seviyesi normal</TableCell>
                  </TableRow>
                ) : (
                  <>
                    {analytics?.lowStock.map((product) => (
                      <TableRow key={product.productId}>
                        <TableCell className="text-2xl">{product.icon}</TableCell>
                        <TableCell className="font-medium">{product.productName}</TableCell>
                        <TableCell className={product.stockQuantity === 0 ? 'text-red-600 font-bold' : 'text-orange-600'}>
                          {product.stockQuantity === 0 ? 'Tükendi' : product.stockQuantity}
                        </TableCell>
                        <TableCell>
                          <Badge variant={product.department === 'kitchen' ? 'default' : 'secondary'}>
                            {product.department === 'kitchen' ? '🍳 Mutfak' : '🍺 Bar'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={product.stockQuantity === 0 ? 'destructive' : 'default'}>
                            {product.stockQuantity === 0 ? 'Kritik' : 'Düşük'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                    {analytics?.recommendations.filter(r => !analytics?.lowStock.find(l => l.productId === r.productId)).map((product) => (
                      <TableRow key={product.productId}>
                        <TableCell className="text-2xl">{product.icon}</TableCell>
                        <TableCell className="font-medium">{product.productName}</TableCell>
                        <TableCell className="text-orange-600">{product.stockQuantity}</TableCell>
                        <TableCell>
                          <Badge variant={product.department === 'kitchen' ? 'default' : 'secondary'}>
                            {product.department === 'kitchen' ? '🍳 Mutfak' : '🍺 Bar'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-blue-50">Öneri</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Düşük Stok (Detaylı) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">⚠️ Düşük Stok (Detaylı)</CardTitle>
            <CardDescription>Stok seviyesi kritik olan ürünler</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ürün</TableHead>
                  <TableHead>Mevcut Stok</TableHead>
                  <TableHead>Min. Stok</TableHead>
                  <TableHead>Durum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!analytics?.lowStock || analytics.lowStock.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">Stok seviyesi normal</TableCell>
                  </TableRow>
                ) : (
                  analytics.lowStock.map((product) => (
                    <TableRow key={product.productId}>
                      <TableCell className="font-medium">{product.productName}</TableCell>
                      <TableCell className={product.stockQuantity === 0 ? 'text-red-600 font-bold' : 'text-orange-600'}>
                        {product.stockQuantity}
                      </TableCell>
                      <TableCell>{product.minStockThreshold}</TableCell>
                      <TableCell>
                        <Badge variant={product.stockQuantity === 0 ? 'destructive' : 'default'}>
                          {product.stockQuantity === 0 ? 'Tükendi' : 'Düşük'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Öneriler */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">💡 Stok Önerileri</CardTitle>
            <CardDescription>Yeniden sipariş için önerilen ürünler</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ürün</TableHead>
                  <TableHead>Satış Adedi</TableHead>
                  <TableHead>Mevcut Stok</TableHead>
                  <TableHead>Öneri</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!analytics?.recommendations || analytics.recommendations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">Öneri bulunmuyor</TableCell>
                  </TableRow>
                ) : (
                  analytics.recommendations.map((product) => {
                    const suggestedOrder = Math.max(product.totalQuantity * 2, product.minStockThreshold * 3);
                    return (
                      <TableRow key={product.productId}>
                        <TableCell className="font-medium">{product.productName}</TableCell>
                        <TableCell>{product.totalQuantity}</TableCell>
                        <TableCell className="text-orange-600">{product.stockQuantity}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-blue-50">{suggestedOrder} adet sipariş et</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

      </div> 
      {/* 2 Sütunlu Grid Sonu */}

      {/* Aylık Ciro Raporlaması - Tam Genişlik (Grid Dışında) */}
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">💰 Aylık Ciro Raporlaması</CardTitle>
          <CardDescription>Son 12 ayın ciro ve sipariş istatistikleri</CardDescription>
        </CardHeader>
        <CardContent>
          {!monthlyRevenue || monthlyRevenue.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">Henüz ciro verisi yok</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Yıl</TableHead>
                  <TableHead>Ay</TableHead>
                  <TableHead>Toplam Ciro</TableHead>
                  <TableHead>Sipariş Sayısı</TableHead>
                  <TableHead>Ortalama Sipariş Tutarı</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlyRevenue.map((revenue) => (
                  <TableRow key={revenue.id}>
                    <TableCell className="font-medium">{revenue.year}</TableCell>
                    <TableCell>
                      {new Date(revenue.year, revenue.month - 1).toLocaleString('tr-TR', { month: 'long' })}
                    </TableCell>
                    <TableCell className="font-bold text-green-600">{Number(revenue.total_revenue).toFixed(2)} ₺</TableCell>
                    <TableCell>{revenue.total_orders}</TableCell>
                    <TableCell>{Number(revenue.average_order_value).toFixed(2)} ₺</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<div className="container mx-auto px-4 py-8"><Skeleton className="h-96" /></div>}>
      <AnalyticsContent />
    </Suspense>
  );
}