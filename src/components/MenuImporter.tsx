'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { parseMenuLine, parsePrice, parseStock } from '@/lib/utils/menuParse';

interface MenuImporterProps {
  branchId: string;
  onImportComplete: () => void;
}

interface ParsedProduct {
  id: string;
  kategori: string;
  urun: string;
  fiyat: number;
  stock: number | null;
  departman: 'kitchen' | 'bar';
  icon: string;
}

export function MenuImporter({ branchId, onImportComplete }: MenuImporterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'excel' | 'vision' | 'text' | 'manual'>('excel');
  const [parsedProducts, setParsedProducts] = useState<ParsedProduct[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  
  // Excel/CSV state
  const [excelFile, setExcelFile] = useState<File | null>(null);
  
  // Vision state
  const [visionFile, setVisionFile] = useState<File | null>(null);
  
  // Text state
  const [textContent, setTextContent] = useState('');
  
  // Manual add state
  const [manualProduct, setManualProduct] = useState({
    urun: '',
    fiyat: 0,
    stock: null as number | null,
    kategori: '',
    departman: 'kitchen' as 'kitchen' | 'bar',
    icon: '🍽️',
  });

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExcelFile(file);
    setIsProcessing(true);

    try {
      // Büyük kütüphane, yalnız dosya seçilince insin
      const XLSX = await import('xlsx');
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array', codepage: 65001 });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as string[][];

      const products: ParsedProduct[] = [];
      jsonData.slice(1).forEach((row, index) => {
        if (row.length >= 2) {
          const productName = row[0]?.toString() || '';
          const price = parsePrice(row[1]);
          const category = row[2]?.toString() || predictCategory(productName);
          const department = row[3]?.toString()?.toLowerCase() === 'bar' ? 'bar' : 'kitchen';
          const stock = parseStock(row[4]);

          if (productName && price > 0) {
            const icon = predictIcon(productName);
            products.push({
              id: `temp-${index}`,
              kategori: category,
              urun: productName,
              fiyat: price,
              stock: stock,
              departman: department,
              icon,
            });
          }
        }
      });

      setParsedProducts(products);
      setShowConfirmation(true);
    } catch (error) {
      console.error('Excel parsing error:', error);
      alert('Dosya okuma hatası');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVisionUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setVisionFile(file);
    setIsProcessing(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/menu-import/vision', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (result.success) {
        const products: ParsedProduct[] = result.data.map((item: any, index: number) => {
          const category = item.category || predictCategory(item.name);
          const icon = predictIcon(item.name);
          return {
            id: `temp-${index}`,
            kategori: category,
            urun: item.name,
            fiyat: item.price,
            stock: null,
            departman: category === 'Kahveler' || category === 'Çaylar' || category === 'İçecekler' ? 'bar' : 'kitchen',
            icon,
          };
        });

        setParsedProducts(products);
        setShowConfirmation(true);
      } else {
        alert(result.error || 'Görüntü işleme hatası');
      }
    } catch (error) {
      console.error('Vision API error:', error);
      alert('Görüntü işleme hatası');
    } finally {
      setIsProcessing(false);
    }
  };

  const predictCategory = (productName: string): string => {
    const lowerName = productName.toLowerCase();
    
    if (lowerName.includes('kahve') || lowerName.includes('latte') || lowerName.includes('espresso') || 
        lowerName.includes('americano') || lowerName.includes('cappuccino') || lowerName.includes('mocha') ||
        lowerName.includes('filtre') || lowerName.includes('türk')) {
      return 'Kahveler';
    }
    if (lowerName.includes('çay') || lowerName.includes('adaçayı') || lowerName.includes('ihlamur') ||
        lowerName.includes('green tea') || lowerName.includes('matcha') || lowerName.includes('chai')) {
      return 'Çaylar';
    }
    if (lowerName.includes('trileçe') || lowerName.includes('cedric') || lowerName.includes('magnolia') ||
        lowerName.includes('waffle') || lowerName.includes('tatlı') || lowerName.includes('pasta') ||
        lowerName.includes('cheesecake') || lowerName.includes('tiramisu') || lowerName.includes('brownie') ||
        lowerName.includes('pancake') || lowerName.includes('crepe')) {
      return 'Tatlılar';
    }
    if (lowerName.includes('içecek') || lowerName.includes('su') || lowerName.includes('kola') ||
        lowerName.includes('fanta') || lowerName.includes('sprite') || lowerName.includes('gazoz') ||
        lowerName.includes('meyve suyu') || lowerName.includes('limonata') || lowerName.includes('ayran')) {
      return 'İçecekler';
    }
    if (lowerName.includes('yemek') || lowerName.includes('tost') || lowerName.includes('sandviç') ||
        lowerName.includes('burger') || lowerName.includes('pizza') || lowerName.includes('makarna') ||
        lowerName.includes('salata') || lowerName.includes('hamburger') || lowerName.includes('tavuk')) {
      return 'Ana Yemekler';
    }
    
    return 'Diğer';
  };

  const predictIcon = (productName: string): string => {
    const lowerName = productName.toLowerCase();
    
    if (lowerName.includes('burger') || lowerName.includes('hamburger') || lowerName.includes('sandviç') || lowerName.includes('tost')) {
      return '🍔';
    }
    if (lowerName.includes('pizza')) {
      return '🍕';
    }
    if (lowerName.includes('salata')) {
      return '🥗';
    }
    if (lowerName.includes('çorba')) {
      return '🍲';
    }
    if (lowerName.includes('tavuk')) {
      return '🍗';
    }
    if (lowerName.includes('et') || lowerName.includes('biftek') || lowerName.includes('steak')) {
      return '🥩';
    }
    if (lowerName.includes('makarna')) {
      return '🍝';
    }
    if (lowerName.includes('pilav')) {
      return '🍚';
    }
    if (lowerName.includes('kahve') || lowerName.includes('latte') || lowerName.includes('espresso') || lowerName.includes('cappuccino')) {
      return '☕';
    }
    if (lowerName.includes('çay')) {
      return '🍵';
    }
    if (lowerName.includes('su')) {
      return '💧';
    }
    if (lowerName.includes('kola') || lowerName.includes('gazoz') || lowerName.includes('fanta') || lowerName.includes('sprite')) {
      return '🥤';
    }
    if (lowerName.includes('bira')) {
      return '🍺';
    }
    if (lowerName.includes('şarap')) {
      return '🍷';
    }
    if (lowerName.includes('kokteyl')) {
      return '🍸';
    }
    if (lowerName.includes('tatlı') || lowerName.includes('pasta') || lowerName.includes('cheesecake') || lowerName.includes('tiramisu') || lowerName.includes('trileçe')) {
      return '🍰';
    }
    if (lowerName.includes('dondurma')) {
      return '🍦';
    }
    if (lowerName.includes('waffle') || lowerName.includes('pancake')) {
      return '🧇';
    }
    if (lowerName.includes('kurabiye') || lowerName.includes('cookie')) {
      return '🍪';
    }
    if (lowerName.includes('yumurta') || lowerName.includes('omlet') || lowerName.includes('menemen') || lowerName.includes('kahvaltı')) {
      return '🍳';
    }
    
    return '🍽️';
  };

  const handleTextParse = () => {
    setIsProcessing(true);

    try {
      const lines = textContent.split('\n').filter(line => line.trim());
      const products: ParsedProduct[] = [];

      lines.forEach((line, index) => {
        const { name: productName, price } = parseMenuLine(line);

        if (productName && price > 0) {
          const category = predictCategory(productName);
          const icon = predictIcon(productName);
          
          products.push({
            id: `temp-${index}`,
            kategori: category,
            urun: productName,
            fiyat: price,
            stock: null,
            departman: category === 'Kahveler' || category === 'Çaylar' || category === 'İçecekler' ? 'bar' : 'kitchen',
            icon,
          });
        }
      });

      setParsedProducts(products);
      setShowConfirmation(true);
    } catch (error) {
      console.error('Text parsing error:', error);
      alert('Metin işleme hatası');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualAdd = () => {
    if (!manualProduct.urun || manualProduct.fiyat <= 0) {
      alert('Lütfen ürün adı ve fiyat girin');
      return;
    }

    const category = manualProduct.kategori || predictCategory(manualProduct.urun);
    const icon = predictIcon(manualProduct.urun);
    const newProduct: ParsedProduct = {
      id: `temp-${Date.now()}`,
      kategori: category,
      urun: manualProduct.urun,
      fiyat: manualProduct.fiyat,
      stock: manualProduct.stock,
      departman: manualProduct.departman,
      icon,
    };

    setParsedProducts([...parsedProducts, newProduct]);
    setManualProduct({
      urun: '',
      fiyat: 0,
      stock: null,
      kategori: '',
      departman: 'kitchen',
      icon: '🍽️',
    });
    setShowConfirmation(true);
  };

  const handleProductUpdate = (id: string, field: keyof ParsedProduct, value: string | number | null) => {
    setParsedProducts(prev =>
      prev.map(product =>
        product.id === id ? { ...product, [field]: value } : product
      )
    );
  };

  const handleProductDelete = (id: string) => {
    setParsedProducts(prev => prev.filter(product => product.id !== id));
  };

  const handleFinalImport = async () => {
    setIsProcessing(true);

    try {
      const response = await fetch('/api/menu-import/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          branchId,
          products: parsedProducts,
        }),
      });

      const result = await response.json();

      if (result.success) {
        alert(`Menü başarıyla yüklendi! ${result.createdCategories} kategori ve ${result.createdProducts} ürün oluşturuldu.`);
        setIsOpen(false);
        setParsedProducts([]);
        setShowConfirmation(false);
        setExcelFile(null);
        setVisionFile(null);
        setTextContent('');
        onImportComplete();
      } else {
        alert('İçe aktarma hatası: ' + result.error);
      }
    } catch (error) {
      console.error('Import error:', error);
      alert('İçe aktarma hatası');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2 bg-orange-500 hover:bg-orange-600 text-white text-lg px-6 py-3 shadow-lg">
          🪄 Akıllı Menü Sihirbazı
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">🚀 Akıllı Menü Yükleme Sihirbazı</DialogTitle>
          <DialogDescription>
            Menünüzü 4 farklı yöntemle saniyeler içinde sisteme aktarın
          </DialogDescription>
        </DialogHeader>

        {!showConfirmation ? (
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "excel" | "vision" | "text" | "manual")}>
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="excel">📊 Excel/CSV</TabsTrigger>
              <TabsTrigger value="vision">🤖 AI Vision</TabsTrigger>
              <TabsTrigger value="text">📝 Metin</TabsTrigger>
              <TabsTrigger value="manual">✏️ Manuel</TabsTrigger>
            </TabsList>

            <TabsContent value="excel" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Excel/CSV ile Toplu Yükleme</CardTitle>
                  <CardDescription>
                    Excel veya CSV dosyanızı yükleyin, sistem otomatik olarak ürünleri analiz etsin
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="border-2 border-dashed rounded-lg p-8 text-center">
                    <Input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleExcelUpload}
                      disabled={isProcessing}
                      className="max-w-xs mx-auto"
                    />
                    <p className="text-sm text-muted-foreground mt-2">
                      .xlsx, .xls veya .csv dosyası
                    </p>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    <p className="font-semibold mb-2">Beklenen format:</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>Sütun 1: Ürün Adı</li>
                      <li>Sütun 2: Fiyat</li>
                      <li>Sütun 3: Kategori (opsiyonel)</li>
                      <li>Sütun 4: Departman (Mutfak/Bar, opsiyonel)</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="vision" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Yapay Zeka ile Fotoğraftan Tarama</CardTitle>
                  <CardDescription>
                    Menü fotoğrafınızı yükleyin, AI ürünleri ve kategorileri otomatik tespit etsin
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="border-2 border-dashed rounded-lg p-8 text-center">
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handleVisionUpload}
                      disabled={isProcessing}
                      className="max-w-xs mx-auto"
                    />
                    <p className="text-sm text-muted-foreground mt-2">
                      .jpg, .png, .jpeg dosyası
                    </p>
                  </div>
                  {isProcessing && (
                    <div className="text-center space-y-4">
                      <Skeleton className="h-4 w-full mb-2" />
                      <Skeleton className="h-4 w-3/4 mb-2" />
                      <Skeleton className="h-4 w-1/2" />
                      <p className="text-sm text-muted-foreground mt-4">
                        AI görüntüyü analiz ediyor...
                      </p>
                      <Button
                        variant="destructive"
                        onClick={() => {
                          setIsProcessing(false);
                          setVisionFile(null);
                        }}
                        className="mt-2"
                      >
                        İptal
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="text" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Akıllı Kopyala-Yapıştır</CardTitle>
                  <CardDescription>
                    Metin halindeki menüyü yapıştırın, sistem otomatik olarak analiz etsin
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Textarea
                    placeholder="Menünüzü buraya yapıştırın...&#10;Örnek:&#10;Filtre Kahve 45 TL&#10;Vanilya Latte 65 TL&#10;Trileçe 120 TL"
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    disabled={isProcessing}
                    rows={10}
                    className="font-mono text-sm"
                  />
                  <Button
                    onClick={handleTextParse}
                    disabled={isProcessing || !textContent.trim()}
                    className="w-full bg-orange-500 hover:bg-orange-600 text-white"
                  >
                    {isProcessing ? 'Analiz ediliyor...' : 'Analiz Et'}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="manual" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Manuel Ürün Ekleme</CardTitle>
                  <CardDescription>
                    Tek tek ürün eklemek için bu formu kullanın
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label>Ürün Adı</Label>
                    <Input
                      value={manualProduct.urun}
                      onChange={(e) => setManualProduct({ ...manualProduct, urun: e.target.value })}
                      placeholder="Örn: Filtre Kahve"
                    />
                  </div>
                  <div>
                    <Label>Fiyat (₺)</Label>
                    <Input
                      type="number"
                      value={manualProduct.fiyat}
                      onChange={(e) => setManualProduct({ ...manualProduct, fiyat: parseFloat(e.target.value) || 0 })}
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <Label>Stok</Label>
                    <Input
                      type="number"
                      value={manualProduct.stock ?? ''}
                      onChange={(e) => setManualProduct({ ...manualProduct, stock: e.target.value ? parseInt(e.target.value) : null })}
                      placeholder="Boş = Sınırsız"
                    />
                  </div>
                  <div>
                    <Label>Kategori</Label>
                    <Input
                      value={manualProduct.kategori}
                      onChange={(e) => setManualProduct({ ...manualProduct, kategori: e.target.value })}
                      placeholder="Boş bırakırsanız otomatik tahmin edilir"
                    />
                  </div>
                  <div>
                    <Label>Departman</Label>
                    <select
                      value={manualProduct.departman}
                      onChange={(e) => setManualProduct({ ...manualProduct, departman: e.target.value as 'kitchen' | 'bar' })}
                      className="w-full h-10 px-3 py-2 border border-stone-300 rounded-md bg-white"
                    >
                      <option value="kitchen">Mutfak</option>
                      <option value="bar">Bar</option>
                    </select>
                  </div>
                  <div>
                    <Label>İkon</Label>
                    <div className="space-y-2">
                      <select
                        value={manualProduct.icon}
                        onChange={(e) => setManualProduct({ ...manualProduct, icon: e.target.value })}
                        className="w-full h-10 px-3 py-2 border border-stone-300 rounded-md bg-white"
                      >
                        <option value="🍔">🍔 Burger</option>
                        <option value="🍕">🍕 Pizza</option>
                        <option value="🥗">🥗 Salata</option>
                        <option value="🍲">🍲 Çorba</option>
                        <option value="🍗">🍗 Tavuk</option>
                        <option value="🥩">🥩 Et</option>
                        <option value="🍝">🍝 Makarna</option>
                        <option value="🍚">🍚 Pilav</option>
                        <option value="☕">☕ Kahve</option>
                        <option value="🍵">🍵 Çay</option>
                        <option value="💧">💧 Su</option>
                        <option value="🥤">🥤 İçecek</option>
                        <option value="🍺">🍺 Bira</option>
                        <option value="🍷">🍷 Şarap</option>
                        <option value="🍸">🍸 Kokteyl</option>
                        <option value="🍰">🍰 Tatlı</option>
                        <option value="🍦">🍦 Dondurma</option>
                        <option value="🧇">🧇 Waffle</option>
                        <option value="🍪">🍪 Kurabiye</option>
                        <option value="🍳">🍳 Kahvaltı</option>
                        <option value="🍽️">🍽️ Diğer</option>
                      </select>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-stone-500">veya kendi görselini yükle:</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onloadend = () => {
                                setManualProduct({ ...manualProduct, icon: reader.result as string });
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                          className="text-xs"
                        />
                      </div>
                    </div>
                  </div>
                  <Button
                    onClick={handleManualAdd}
                    disabled={isProcessing || !manualProduct.urun || manualProduct.fiyat <= 0}
                    className="w-full bg-orange-500 hover:bg-orange-600 text-white"
                  >
                    {isProcessing ? 'Ekleniyor...' : 'Ürünü Ekle'}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">✅ Analiz Tamamlandı!</h3>
                <p className="text-sm text-muted-foreground">
                  {parsedProducts.length} ürün tespit edildi. Lütfen son kontrolleri yapın.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => setShowConfirmation(false)}
                className="bg-stone-100 text-stone-700 hover:bg-stone-200 border-stone-200"
              >
                ← Geri
              </Button>
            </div>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kategori</TableHead>
                      <TableHead>Ürün Adı</TableHead>
                      <TableHead>Fiyat (₺)</TableHead>
                      <TableHead>Stok</TableHead>
                      <TableHead>Departman</TableHead>
                      <TableHead>İkon</TableHead>
                      <TableHead className="w-20">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedProducts.map((product) => (
                      <TableRow key={product.id}>
                        <TableCell>
                          <Input
                            value={product.kategori}
                            onChange={(e) => handleProductUpdate(product.id, 'kategori', e.target.value)}
                            className="h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={product.urun}
                            onChange={(e) => handleProductUpdate(product.id, 'urun', e.target.value)}
                            className="h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={product.fiyat}
                            onChange={(e) => handleProductUpdate(product.id, 'fiyat', parseFloat(e.target.value))}
                            className="h-8 w-24"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={product.stock ?? ''}
                            onChange={(e) => handleProductUpdate(product.id, 'stock', e.target.value ? parseInt(e.target.value) : null)}
                            className="h-8 w-20"
                            placeholder="Boş = Sınırsız"
                          />
                        </TableCell>
                        <TableCell>
                          <Badge variant={product.departman === 'bar' ? 'default' : 'secondary'}>
                            {product.departman === 'bar' ? 'Bar' : 'Mutfak'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <select
                              value={product.icon}
                              onChange={(e) => handleProductUpdate(product.id, 'icon', e.target.value)}
                              className="h-8 w-16 text-lg"
                            >
                              <option value="🍔">🍔</option>
                              <option value="🍕">🍕</option>
                              <option value="🥗">🥗</option>
                              <option value="🍲">🍲</option>
                              <option value="🍗">🍗</option>
                              <option value="🥩">🥩</option>
                              <option value="🍝">🍝</option>
                              <option value="🍚">🍚</option>
                              <option value="☕">☕</option>
                              <option value="🍵">🍵</option>
                              <option value="💧">💧</option>
                              <option value="🥤">🥤</option>
                              <option value="🍺">🍺</option>
                              <option value="🍷">🍷</option>
                              <option value="🍸">🍸</option>
                              <option value="🍰">🍰</option>
                              <option value="🍦">🍦</option>
                              <option value="🧇">🧇</option>
                              <option value="🍪">🍪</option>
                              <option value="🍳">🍳</option>
                              <option value="🍽️">🍽️</option>
                            </select>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    handleProductUpdate(product.id, 'icon', reader.result as string);
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                              className="text-xs"
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleProductDelete(product.id)}
                            className="text-destructive hover:text-destructive"
                          >
                            🗑️
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Button
              onClick={handleFinalImport}
              disabled={isProcessing || parsedProducts.length === 0}
              className="w-full bg-orange-500 hover:bg-orange-600 text-white"
              size="lg"
            >
              {isProcessing ? 'Kaydediliyor...' : '🚀 Menüyü Sisteme Kaydet'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}