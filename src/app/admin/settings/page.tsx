'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { updateCafe } from '@/lib/db/services/cafeService';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { motion, AnimatePresence } from 'framer-motion';
import type { BranchSettings } from '@/types/cafe';

export const dynamic = 'force-dynamic';

function SettingsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const branchId = searchParams.get('branch_id');
  
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  // Ayarlar yüklenmeden otomatik kayıt çalışırsa boş değerler gerçek bilgilerin üstüne yazılır
  const [loaded, setLoaded] = useState(false);
  const skipNextSave = useRef(true);
  
  const [settings, setSettings] = useState({
    name: '',
    description: '',
    address: '',
    phone: '',
    email: '',
    taxRate: 18,
    showTax: true,
    currency: '₺',
    closingTime: '23:00',
    enableWaiterCall: true,
    enableOnlineOrders: true,
    enableBillRequest: true,
    enableBillRequestType: 'both', // 'cash', 'card', 'both'
    enableRatings: true,
    showProductImages: true,
    theme: 'orange' as 'orange' | 'dark' | 'green' | 'blue' | 'burgundy' | 'amber' | 'rose' | 'emerald',
    welcomeMessage: '',
    cafeTitle: '',
    cafeSubtitle: '',
    isOrderingActive: true,
    isFeedbackActive: true,
    workingHours: {
      monday: { open: '09:00', close: '22:00', isClosed: false },
      tuesday: { open: '09:00', close: '22:00', isClosed: false },
      wednesday: { open: '09:00', close: '22:00', isClosed: false },
      thursday: { open: '09:00', close: '22:00', isClosed: false },
      friday: { open: '09:00', close: '23:00', isClosed: false },
      saturday: { open: '10:00', close: '23:00', isClosed: false },
      sunday: { open: '10:00', close: '21:00', isClosed: false },
    },
  });

  // Autosave with debounce
  useEffect(() => {
    if (!branchId || !loaded) return;
    if (skipNextSave.current) {
      // İlk değişim yüklenen değerlerin kendisidir, kaydetmeye gerek yok
      skipNextSave.current = false;
      return;
    }
    const timeoutId = setTimeout(async () => {
      setSaveStatus('saving');
      
      try {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(branchId)) {
          console.error('Invalid branchId format for update:', branchId);
          setSaveStatus('error');
          return;
        }

        const cafeSettings = {
          name: settings.name,
          description: settings.description,
          address: settings.address,
          phone: settings.phone,
          email: settings.email,
          tax_rate: settings.taxRate,
          show_tax: settings.showTax,
          currency: settings.currency,
          settings: {
            enableOnlineOrders: settings.enableOnlineOrders,
            is_bill_request_active: settings.enableBillRequest,
            bill_request_type: settings.enableBillRequestType,
            enableRatings: settings.isFeedbackActive,
            show_product_images: settings.showProductImages,
            theme: settings.theme,
            is_waiter_call_active: settings.enableWaiterCall,
            is_ordering_active: settings.isOrderingActive,
            is_feedback_active: settings.isFeedbackActive,
            working_hours: {
              monday: {
                open: settings.workingHours.monday.open,
                close: settings.workingHours.monday.close,
                is_closed: settings.workingHours.monday.isClosed
              },
              tuesday: {
                open: settings.workingHours.tuesday.open,
                close: settings.workingHours.tuesday.close,
                is_closed: settings.workingHours.tuesday.isClosed
              },
              wednesday: {
                open: settings.workingHours.wednesday.open,
                close: settings.workingHours.wednesday.close,
                is_closed: settings.workingHours.wednesday.isClosed
              },
              thursday: {
                open: settings.workingHours.thursday.open,
                close: settings.workingHours.thursday.close,
                is_closed: settings.workingHours.thursday.isClosed
              },
              friday: {
                open: settings.workingHours.friday.open,
                close: settings.workingHours.friday.close,
                is_closed: settings.workingHours.friday.isClosed
              },
              saturday: {
                open: settings.workingHours.saturday.open,
                close: settings.workingHours.saturday.close,
                is_closed: settings.workingHours.saturday.isClosed
              },
              sunday: {
                open: settings.workingHours.sunday.open,
                close: settings.workingHours.sunday.close,
                is_closed: settings.workingHours.sunday.isClosed
              }
            },
            welcomeMessage: settings.welcomeMessage,
          } as BranchSettings
        };
        
        // STRICT: Database write must succeed before considering save successful
        const result = await updateCafe(branchId, cafeSettings as any);
        
        if (result.ok) {
          // Only update save status after successful database write
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);
        } else {
          console.error('DATABASE-FOCUSED: Save failed, changes not persisted:', result.error);
          setSaveStatus('error');
          // Consider reverting local state to match database on error
        }
      } catch (err) {
        console.error('DATABASE-FOCUSED: Unexpected error during save:', err);
        setSaveStatus('error');
        // Consider reverting local state to match database on error
      }
    }, 1500); // 1.5 second debounce

    return () => clearTimeout(timeoutId);
  }, [settings, branchId, loaded]);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      setLoaded(false);
      
      try {
        const supabase = createClient();

        if (branchId) {
          const { data: finalCafe } = await supabase.from('branches').select('*').eq('id', branchId).maybeSingle();
          if (finalCafe) {
            const cafeSettings = finalCafe.settings as BranchSettings || {};
            const defaultWorkingHours = {
              monday: { open: '09:00', close: '22:00', isClosed: false },
              tuesday: { open: '09:00', close: '22:00', isClosed: false },
              wednesday: { open: '09:00', close: '22:00', isClosed: false },
              thursday: { open: '09:00', close: '22:00', isClosed: false },
              friday: { open: '09:00', close: '23:00', isClosed: false },
              saturday: { open: '10:00', close: '23:00', isClosed: false },
              sunday: { open: '10:00', close: '21:00', isClosed: false },
            };

            const mappedWorkingHours = cafeSettings.working_hours ? {
              monday: {
                open: cafeSettings.working_hours.monday?.open || '09:00',
                close: cafeSettings.working_hours.monday?.close || '22:00',
                isClosed: cafeSettings.working_hours.monday?.is_closed ?? false
              },
              tuesday: {
                open: cafeSettings.working_hours.tuesday?.open || '09:00',
                close: cafeSettings.working_hours.tuesday?.close || '22:00',
                isClosed: cafeSettings.working_hours.tuesday?.is_closed ?? false
              },
              wednesday: {
                open: cafeSettings.working_hours.wednesday?.open || '09:00',
                close: cafeSettings.working_hours.wednesday?.close || '22:00',
                isClosed: cafeSettings.working_hours.wednesday?.is_closed ?? false
              },
              thursday: {
                open: cafeSettings.working_hours.thursday?.open || '09:00',
                close: cafeSettings.working_hours.thursday?.close || '22:00',
                isClosed: cafeSettings.working_hours.thursday?.is_closed ?? false
              },
              friday: {
                open: cafeSettings.working_hours.friday?.open || '09:00',
                close: cafeSettings.working_hours.friday?.close || '22:00',
                isClosed: cafeSettings.working_hours.friday?.is_closed ?? false
              },
              saturday: {
                open: cafeSettings.working_hours.saturday?.open || '09:00',
                close: cafeSettings.working_hours.saturday?.close || '22:00',
                isClosed: cafeSettings.working_hours.saturday?.is_closed ?? false
              },
              sunday: {
                open: cafeSettings.working_hours.sunday?.open || '09:00',
                close: cafeSettings.working_hours.sunday?.close || '22:00',
                isClosed: cafeSettings.working_hours.sunday?.is_closed ?? false
              }
            } : defaultWorkingHours;

            setSettings({
              name: finalCafe.name || '',
              description: finalCafe.description || '',
              address: finalCafe.address || '',
              phone: finalCafe.phone || '',
              email: finalCafe.email || '',
              taxRate: finalCafe.tax_rate ?? 18,
              showTax: finalCafe.show_tax !== false,
              currency: finalCafe.currency || '₺',
              closingTime: '23:00',
              enableWaiterCall: cafeSettings.is_waiter_call_active !== false,
              enableOnlineOrders: cafeSettings.enableOnlineOrders !== false,
              enableBillRequest: cafeSettings.is_bill_request_active !== false,
              enableBillRequestType: cafeSettings.bill_request_type || 'both',
              enableRatings: cafeSettings.is_feedback_active !== false,
              showProductImages: cafeSettings.show_product_images !== false,
              theme: cafeSettings.theme || 'orange',
              welcomeMessage: cafeSettings.welcomeMessage || '',
              cafeTitle: finalCafe.name || '',
              cafeSubtitle: finalCafe.description || '',
              isOrderingActive: cafeSettings.is_ordering_active !== false,
              isFeedbackActive: cafeSettings.is_feedback_active !== false,
              workingHours: mappedWorkingHours,
            });
            skipNextSave.current = true;
            setLoaded(true);
          } else {
            setError("Kafe bulunamadı");
          }
        } else {
          setError("Kafe bilgisi bulunamadı");
        }
      } catch (err) {
        console.error('Error fetching cafe settings:', err);
        setError(err instanceof Error ? err.message : 'Bir hata oluştu');
      }
      
      setLoading(false);
    }

    fetchData();
  }, [branchId]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Skeleton className="h-8 w-48 mb-6" />
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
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
    <motion.div
      className="container mx-auto px-4 py-8"
      style={{ overflowX: 'hidden' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">⚙️ Genel Ayarlar</h1>
          <p className="text-muted-foreground">İşletme ayarlarınızı yönetin</p>
        </div>
        <div className="flex items-center gap-2">
          {saveStatus === 'saving' && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span>Kaydediliyor...</span>
            </div>
          )}
          {saveStatus === 'saved' && (
            <div className="flex items-center gap-2 text-sm text-green-600">
              <span>✓</span>
              <span>Kaydedildi</span>
            </div>
          )}
          {saveStatus === 'error' && (
            <div className="flex items-center gap-2 text-sm text-red-600">
              <span>✗</span>
              <span>Hata</span>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {/* İşletme Bilgileri */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>İşletme Bilgileri</CardTitle>
              <CardDescription>İşletmenizin temel bilgileri</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="name">İşletme Adı</Label>
                <Input
                  id="name"
                  value={settings.name}
                  onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                  placeholder="Örn: Ordexa Cafe"
                />
              </div>
              <div>
                <Label htmlFor="description">Açıklama</Label>
                <Input
                  id="description"
                  value={settings.description}
                  onChange={(e) => setSettings({ ...settings, description: e.target.value })}
                  placeholder="İşletmeniz hakkında kısa açıklama"
                />
              </div>
              <div>
                <Label htmlFor="address">Adres</Label>
                <Input
                  id="address"
                  value={settings.address}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                  placeholder="İşletme adresi"
                />
              </div>
              <div>
                <Label htmlFor="phone">Telefon</Label>
                <Input
                  id="phone"
                  value={settings.phone}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  placeholder="İletişim telefonu"
                />
              </div>
              <div>
                <Label htmlFor="email">E-posta</Label>
                <Input
                  id="email"
                  value={settings.email}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  placeholder="İletişim e-postası"
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* KDV Ayarları */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>KDV/Vergi Ayarları</CardTitle>
              <CardDescription>KDV hesaplama ve gösterim ayarları</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="showTax">KDV/Vergi Uygula</Label>
                  <p className="text-sm text-muted-foreground">
                    Kapatılırsa KDV hesaplanmaz ve gösterilmez
                  </p>
                </div>
                <Switch
                  id="showTax"
                  checked={settings.showTax}
                  onCheckedChange={(checked) => setSettings({ ...settings, showTax: checked })}
                />
              </div>
              {settings.showTax && (
                <div>
                  <Label htmlFor="taxRate">KDV Oranı (%)</Label>
                  <Input
                    id="taxRate"
                    type="number"
                    value={settings.taxRate}
                  onChange={(e) => setSettings({ ...settings, taxRate: parseFloat(e.target.value) || 0 })}
                  placeholder="Örn: 18"
                />
              </div>
            )}
          </CardContent>
        </Card>
        </motion.div>

        {/* Çalışma Saatleri */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Çalışma Saatleri</CardTitle>
              <CardDescription>İşletme çalışma saatleri</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {Object.entries(settings.workingHours).map(([day, hours]) => (
                <div key={day} className="flex items-center gap-4 p-3 border rounded-lg">
                  <div className="flex-1">
                    <Label className="capitalize">{day}</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={!hours.isClosed}
                      onCheckedChange={(checked) => 
                        setSettings({
                          ...settings,
                          workingHours: {
                            ...settings.workingHours,
                            [day]: { ...hours, isClosed: !checked }
                          }
                        })
                      }
                    />
                    {!hours.isClosed && (
                      <>
                        <Input
                          type="time"
                          value={hours.open}
                          onChange={(e) => 
                            setSettings({
                              ...settings,
                              workingHours: {
                                ...settings.workingHours,
                                [day]: { ...hours, open: e.target.value }
                              }
                            })
                          }
                          className="w-32"
                        />
                        <span>-</span>
                        <Input
                          type="time"
                          value={hours.close}
                          onChange={(e) => 
                            setSettings({
                              ...settings,
                              workingHours: {
                                ...settings.workingHours,
                                [day]: { ...hours, close: e.target.value }
                              }
                            })
                          }
                          className="w-32"
                        />
                      </>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        {/* Müşteri Özellikleri */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.3 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Müşteri Özellikleri</CardTitle>
              <CardDescription>Müşteri deneyimi ayarları</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="enableWaiterCall">Garson Çağırma Sistemi</Label>
                  <p className="text-sm text-muted-foreground">
                    Müşteriler masadan garson çağırabilsin mi?
                  </p>
                </div>
                <Switch
                  id="enableWaiterCall"
                  checked={settings.enableWaiterCall}
                  onCheckedChange={(checked) => setSettings({ ...settings, enableWaiterCall: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="isOrderingActive">Masaüstü Sipariş Modu</Label>
                  <p className="text-sm text-muted-foreground">
                    Kapatılırsa sadece menü görüntülenir, sipariş alınamaz
                  </p>
                </div>
                <Switch
                  id="isOrderingActive"
                  checked={settings.isOrderingActive}
                  onCheckedChange={(checked) => setSettings({ ...settings, isOrderingActive: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="enableOnlineOrders">Masadan Online Sipariş</Label>
                  <p className="text-sm text-muted-foreground">
                    Müşteriler kendileri sipariş geçebilsin mi?
                  </p>
                </div>
                <Switch
                  id="enableOnlineOrders"
                  checked={settings.enableOnlineOrders}
                  onCheckedChange={(checked) => setSettings({ ...settings, enableOnlineOrders: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="enableBillRequest">Masada Hesap İsteme</Label>
                  <p className="text-sm text-muted-foreground">
                    Müşteriler hesap isteyebilsin mi?
                  </p>
                </div>
                <Switch
                  id="enableBillRequest"
                  checked={settings.enableBillRequest}
                  onCheckedChange={(checked) => setSettings({ ...settings, enableBillRequest: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="isFeedbackActive">Müşteri Değerlendirme Sistemi</Label>
                  <p className="text-sm text-muted-foreground">
                    Müşteriler hizmeti değerlendirebilsin mi?
                  </p>
                </div>
                <Switch
                  id="isFeedbackActive"
                  checked={settings.isFeedbackActive}
                  onCheckedChange={(checked) => setSettings({ ...settings, isFeedbackActive: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="showProductImages">Ürün Görselleri Gösterimi</Label>
                  <p className="text-sm text-muted-foreground">
                    Menüde ürün görselleri gösterilsin mi?
                  </p>
                </div>
                <Switch
                  id="showProductImages"
                  checked={settings.showProductImages}
                  onCheckedChange={(checked) => setSettings({ ...settings, showProductImages: checked })}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Görsel Özelleştirme */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.4 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Görsel Özelleştirme</CardTitle>
              <CardDescription>Tema ve renk ayarları</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="theme">Tema Seçimi</Label>
                <Select
                  value={settings.theme}
                  onValueChange={(value: any) => setSettings({ ...settings, theme: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="orange">Turuncu</SelectItem>
                    <SelectItem value="dark">Koyu</SelectItem>
                    <SelectItem value="green">Yeşil</SelectItem>
                    <SelectItem value="blue">Mavi</SelectItem>
                    <SelectItem value="burgundy">Mürdüm</SelectItem>
                    <SelectItem value="amber">Kehribar</SelectItem>
                    <SelectItem value="rose">Gül Kurusu</SelectItem>
                    <SelectItem value="emerald">Zümrüt Yeşili</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Sipariş Ayarları */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.5 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Sipariş Ayarları</CardTitle>
              <CardDescription>Sipariş mesajları</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="welcomeMessage">Hoş Geldiniz Mesajı</Label>
                <Input
                  id="welcomeMessage"
                  value={settings.welcomeMessage}
                  onChange={(e) => setSettings({ ...settings, welcomeMessage: e.target.value })}
                  placeholder="Örn: Piccolo Mondo'ya Hoş Geldiniz!"
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Hesap İsteme Ayarları */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.6 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Hesap İsteme Ayarları</CardTitle>
              <CardDescription>Ödeme yöntemi seçenekleri</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="enableBillRequestType">Ödeme Yöntemi</Label>
                <Select
                  value={settings.enableBillRequestType}
                onValueChange={(value) => setSettings({ ...settings, enableBillRequestType: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">Hepsi (Nakit + Kredi Kartı)</SelectItem>
                  <SelectItem value="cash">Sadece Nakit</SelectItem>
                  <SelectItem value="card">Sadece Kredi Kartı</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="container mx-auto px-4 py-8"><Skeleton className="h-96" /></div>}>
      <SettingsContent />
    </Suspense>
  );
}
