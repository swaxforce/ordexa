'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { MenuImporter } from '@/components/MenuImporter';
import { getEmojiByProductName, EMOJI_GALLERY } from '@/lib/utils/emojiDictionary';
import { uploadFileToStorage } from '@/lib/supabase/storage';
import { 
  getCategoriesByCafe, 
  createCategoryForCafe, 
  updateCategoryForCafe,
  softDeleteCategoryForCafe,
  bulkDeleteCategories,
  CategoryAdminSelect,
  UpdateCategoryInput 
} from '@/lib/db/services/categoryService';
import { 
  getProductsByCafe, 
  createProduct, 
  updateProduct,
  deleteProduct,
  bulkDeleteProducts,
  ProductAdminSelect,
  CreateProductInput,
  UpdateProductInput 
} from '@/lib/db/services/productService';
import {
  getCampaignsByCafe,
  createCampaign,
  updateCampaign,
  deleteCampaign
} from '@/lib/db/services/campaignService';
import {
  getCouponsByCafe,
  createCoupon,
  deleteCoupon
} from '@/lib/db/services/couponService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export const dynamic = 'force-dynamic';

const DEFAULT_IMAGES = [
  { name: 'Hamburger', url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&h=300&fit=crop', emoji: '🍔' },
  { name: 'Pizza', url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&h=300&fit=crop', emoji: '🍕' },
  { name: 'Kahve', url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&h=300&fit=crop', emoji: '☕' },
  { name: 'Tatlı', url: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=400&h=300&fit=crop', emoji: '🍰' },
  { name: 'İçecek', url: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=400&h=300&fit=crop', emoji: '🥤' },
  { name: 'Salata', url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&h=300&fit=crop', emoji: '🥗' },
  { name: 'Kebap', url: 'https://images.unsplash.com/photo-1603360946369-dc9bb6258143?w=400&h=300&fit=crop', emoji: '🥙' },
  { name: 'Tavuk', url: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?w=400&h=300&fit=crop', emoji: '🍗' },
];

function AdminMenuContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const branchId = searchParams.get('branch_id');
  const [categories, setCategories] = useState<CategoryAdminSelect[]>([]);
  const [products, setProducts] = useState<ProductAdminSelect[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'categories' | 'products' | 'campaigns' | 'coupons'>('categories');
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryAdminSelect | null>(null);
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    icon: '',
    color: '',
    sort_order: 0,
    is_active: true,
  });

  const [editingProduct, setEditingProduct] = useState<ProductAdminSelect | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    price: 0,
    image_url: '',
    category_id: '',
    is_available: true,
    is_featured: false,
    sort_order: 0,
    stock: null as number | null,
    icon: '',
    department: 'kitchen',
  });

  // Auto-assign emoji based on product name
  useEffect(() => {
    if (productForm.name && !productForm.icon) {
      const autoEmoji = getEmojiByProductName(productForm.name);
      setProductForm(prev => ({ ...prev, icon: autoEmoji }));
    }
  }, [productForm.name]);

  const [selectedDefaultImage, setSelectedDefaultImage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [campaignDialogOpen, setCampaignDialogOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<any>(null);
  const [campaignForm, setCampaignForm] = useState({
    title: '',
    description: '',
    image_url: '',
    icon: '🎉',
    discount_price: 0,
    is_active: true,
    sort_order: 0,
  });
  const [coupons, setCoupons] = useState<any[]>([]);
  const [couponDialogOpen, setCouponDialogOpen] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'fixed' as 'fixed' | 'percentage',
    discountValue: 0,
    minOrderAmount: 0,
    maxDiscountAmount: 0,
    usageLimit: 0,
  });
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(new Set());
  const [isDeletingCategoriesBulk, setIsDeletingCategoriesBulk] = useState(false);

  const fetchData = async () => {
    if (!branchId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const [catsResult, prodsResult, campaignsResult, couponsResult] = await Promise.all([
      getCategoriesByCafe(branchId),
      getProductsByCafe(branchId),
      getCampaignsByCafe(branchId),
      getCouponsByCafe(branchId),
    ]);
    
    if (catsResult.ok) setCategories(catsResult.data);
    if (prodsResult.ok) setProducts(prodsResult.data);
    if (campaignsResult.ok) setCampaigns(campaignsResult.data);
    if (couponsResult.ok) setCoupons(couponsResult.data);
    
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [branchId]);

  const handleCampaignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) return;

    if (editingCampaign) {
      const result = await updateCampaign(editingCampaign.id, campaignForm);
      if (result.ok) {
        setCampaigns(campaigns.map(c => c.id === editingCampaign.id ? result.data : c));
        setCampaignDialogOpen(false);
        setEditingCampaign(null);
      } else {
        alert(result.error.message);
      }
    } else {
      const result = await createCampaign({ branchId, ...campaignForm });
      if (result.ok) {
        setCampaigns([...campaigns, result.data]);
        setCampaignDialogOpen(false);
        setCampaignForm({ title: '', description: '', image_url: '', icon: '🎉', discount_price: 0, is_active: true, sort_order: 0 });
      } else {
        alert(result.error.message);
      }
    }
  };

  const handleEditCampaign = (campaign: any) => {
    setEditingCampaign(campaign);
    setCampaignForm({
      title: campaign.title,
      description: campaign.description || '',
      image_url: campaign.image_url || '',
      icon: campaign.icon || '🎉',
      discount_price: campaign.discount_price || 0,
      is_active: campaign.is_active,
      sort_order: campaign.sort_order || 0,
    });
    setCampaignDialogOpen(true);
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    if (!confirm('Bu kampanyayı silmek istediğinizden emin misiniz?')) return;
    
    // Optimistic UI: Remove from local state immediately
    setCampaigns(campaigns.filter(c => c.id !== campaignId));
    
    const result = await deleteCampaign(campaignId);
    if (!result.ok) {
      // Revert if deletion failed
      alert('Kampanya silinemedi: ' + result.error.message);
      fetchData(); // Refresh to restore state
    }
  };

  const handleCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) return;

    const result = await createCoupon({
      branchId,
      code: couponForm.code,
      discountType: couponForm.discountType,
      maxDiscountAmount: couponForm.maxDiscountAmount || undefined,
      discountAmount: couponForm.discountValue,
      minOrderAmount: couponForm.minOrderAmount || undefined,
      maxUsages: couponForm.usageLimit || undefined,
    });

    if (result.ok) {
      setCoupons([...coupons, result.data]);
      setCouponDialogOpen(false);
      setCouponForm({
        code: '',
        discountType: 'fixed',
        discountValue: 0,
        minOrderAmount: 0,
        maxDiscountAmount: 0,
        usageLimit: 0,
      });
    } else {
      alert(result.error.message);
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    if (!confirm('Bu kuponu silmek istediğinizden emin misiniz?')) return;
    
    // Optimistic UI: Remove from local state immediately
    setCoupons(coupons.filter(c => c.id !== couponId));
    
    const result = await deleteCoupon(couponId);
    if (!result.ok) {
      // Revert if deletion failed
      alert('Kupon silinemedi: ' + result.error.message);
      fetchData(); // Refresh to restore state
    }
  };

  const updateProductStock = async (productId: string, newStock: number) => {
    if (!branchId) return;
    
    const result = await updateProduct(branchId, productId, { stock: Math.max(0, newStock) });
    if (result.ok) {
      setProducts(products.map(p => p.id === productId ? { ...p, stock: Math.max(0, newStock) } : p));
    } else {
      alert('Stok güncellenemedi: ' + result.error.message);
    }
  };

  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!branchId) {
      alert("Kafe bilgisi bulunamadı");
      return;
    }

    if (!categoryForm.name.trim()) {
      alert("Kategori adı zorunludur");
      return;
    }

    if (editingCategory) {
      const result = await updateCategoryForCafe(branchId, editingCategory.id, categoryForm as UpdateCategoryInput);
      if (result.ok) {
        setCategories(categories.map(c => c.id === editingCategory.id ? result.data : c));
        alert("Kategori güncellendi");
      } else {
        alert(`Hata: ${result.error.message}`);
      }
    } else {
      const result = await createCategoryForCafe(branchId, categoryForm);
      if (result.ok) {
        setCategories([...categories, result.data]);
        alert("Kategori oluşturuldu");
      } else {
        alert(`Hata: ${result.error.message}`);
      }
    }
    
    setCategoryDialogOpen(false);
    setEditingCategory(null);
    setCategoryForm({ name: '', description: '', icon: '', color: '', sort_order: 0, is_active: true });
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!branchId) {
      alert("Kafe bilgisi bulunamadı");
      return;
    }

    if (!productForm.name.trim()) {
      alert("Ürün adı zorunludur");
      return;
    }

    if (productForm.price <= 0) {
      alert("Fiyat 0'dan büyük olmalıdır");
      return;
    }

    if (!productForm.category_id) {
      alert("Kategori seçimi zorunludur");
      return;
    }
    
    const input: CreateProductInput = {
      branchId,
      ...productForm,
      category_id: productForm.category_id || null,
    };

    if (editingProduct) {
      const result = await updateProduct(branchId, editingProduct.id, productForm as UpdateProductInput);
      if (result.ok) {
        setProducts(products.map(p => p.id === editingProduct.id ? result.data : p));
        alert("Ürün güncellendi");
      } else {
        alert(result.error.message);
      }
    } else {
      const result = await createProduct(input);
      if (result.ok) {
        setProducts([...products, result.data]);
        alert("Ürün oluşturuldu");
      } else {
        alert(result.error.message);
      }
    }
    
    setProductDialogOpen(false);
    setEditingProduct(null);
    setProductForm({ name: '', description: '', price: 0, image_url: '', category_id: '', is_available: true, is_featured: false, sort_order: 0, stock: null, icon: '', department: 'kitchen' });
  };

  const editCategory = (category: CategoryAdminSelect) => {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name,
      description: category.description || '',
      icon: '',
      color: '',
      sort_order: category.sort_order || 0,
      is_active: true,
    });
    setCategoryDialogOpen(true);
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!confirm('Bu kategoriyi silmek istediğinizden emin misiniz?')) return;
    
    // Optimistic UI: Remove from local state immediately
    setCategories(categories.filter(c => c.id !== categoryId));
    
    const result = await softDeleteCategoryForCafe(branchId || '', categoryId);
    if (!result.ok) {
      // Revert if deletion failed
      alert('Kategori silinemedi: ' + result.error.message);
      fetchData(); // Refresh to restore state
    }
  };

  const editProduct = (product: ProductAdminSelect) => {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      description: product.description || '',
      price: product.price,
      image_url: product.image_url || '',
      category_id: product.category_id || '',
      is_available: product.is_available,
      is_featured: product.is_featured,
      sort_order: product.sort_order,
      stock: product.stock,
      icon: product.icon || '',
      department: product.department || 'kitchen',
    });
    setProductDialogOpen(true);
  };

  const handleBulkDelete = async () => {
    if (!branchId) {
      alert("Kafe bilgisi bulunamadı");
      return;
    }

    if (selectedProducts.size === 0) {
      alert("Lütfen silmek için en az bir ürün seçin");
      return;
    }

    if (!confirm(`${selectedProducts.size} ürünü silmek istediğinizden emin misiniz?`)) return;

    setIsDeletingBulk(true);
    
    // Optimistic UI: Remove selected products from local state immediately
    const selectedIdsArray = Array.from(selectedProducts);
    setProducts(products.filter(p => !selectedProducts.has(p.id)));
    setSelectedProducts(new Set());

    const result = await bulkDeleteProducts(branchId, selectedIdsArray);
    if (!result.ok) {
      // Revert if deletion failed
      alert('Ürünler silinemedi: ' + result.error.message);
      fetchData(); // Refresh to restore state
    } else {
      alert('Ürünler başarıyla silindi');
    }

    setIsDeletingBulk(false);
  };

  const toggleProductSelection = (productId: string) => {
    const newSelected = new Set(selectedProducts);
    if (newSelected.has(productId)) {
      newSelected.delete(productId);
    } else {
      newSelected.add(productId);
    }
    setSelectedProducts(newSelected);
  };

  const toggleAllProducts = () => {
    if (selectedProducts.size === products.length) {
      setSelectedProducts(new Set());
    } else {
      setSelectedProducts(new Set(products.map(p => p.id)));
    }
  };

  const handleBulkDeleteCategories = async () => {
    if (!branchId) {
      alert("Cafe ID bulunamadı");
      return;
    }

    if (selectedCategories.size === 0) {
      alert("Lütfen silmek için en az bir kategori seçin");
      return;
    }

    if (!confirm(`${selectedCategories.size} kategoriyi silmek istediğinizden emin misiniz?`)) return;

    setIsDeletingCategoriesBulk(true);
    
    // Optimistic UI: Remove selected categories from local state immediately
    const selectedIdsArray = Array.from(selectedCategories);
    setCategories(categories.filter(c => !selectedCategories.has(c.id)));
    setSelectedCategories(new Set());

    const result = await bulkDeleteCategories(branchId, selectedIdsArray);
    if (!result.ok) {
      alert(result.error.message);
      // Revert optimistic update on error
      fetchData();
    }

    setIsDeletingCategoriesBulk(false);
  };

  const toggleCategorySelection = (categoryId: string) => {
    const newSelected = new Set(selectedCategories);
    if (newSelected.has(categoryId)) {
      newSelected.delete(categoryId);
    } else {
      newSelected.add(categoryId);
    }
    setSelectedCategories(newSelected);
  };

  const toggleAllCategories = () => {
    if (selectedCategories.size === categories.length) {
      setSelectedCategories(new Set());
    } else {
      setSelectedCategories(new Set(categories.map(c => c.id)));
    }
  };

  if (!branchId) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="max-w-md mx-auto">
          <CardContent className="pt-12 text-center">
            <div className="text-6xl mb-4">⚠️</div>
            <h3 className="text-xl font-semibold mb-2">Kafe Bilgisi Bulunamadı</h3>
            <p className="text-muted-foreground mb-4">Lütfen kafe slug ile giriş yapın veya super admin panelinden kafe seçin.</p>
            <Button onClick={() => window.location.href = '/admin/login'} className="bg-stone-100 text-stone-700 hover:bg-stone-200 border-stone-200">
              Giriş Sayfasına Dön
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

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

  return (
    <div style={{ overflowX: 'hidden' }}>
      <div className="mb-8">
        <h1 className="text-3xl font-bold" style={{ color: '#1e293b' }}>Menü Yönetimi</h1>
      </div>
      <div className="flex gap-2">
        <Button
          variant={activeTab === 'categories' ? 'default' : 'outline'}
          onClick={() => setActiveTab('categories')}
          className={activeTab === 'categories' ? 'bg-orange-500 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-200'}
        >
          Kategoriler
        </Button>
        <Button
          variant={activeTab === 'products' ? 'default' : 'outline'}
          onClick={() => setActiveTab('products')}
          className={activeTab === 'products' ? 'bg-orange-500 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-200'}
        >
          Ürünler
        </Button>
        <Button
          variant={activeTab === 'campaigns' ? 'default' : 'outline'}
          onClick={() => setActiveTab('campaigns')}
          className={activeTab === 'campaigns' ? 'bg-orange-500 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-200'}
        >
          Kampanyalar
        </Button>
        <Button
          variant={activeTab === 'coupons' ? 'default' : 'outline'}
          onClick={() => setActiveTab('coupons')}
          className={activeTab === 'coupons' ? 'bg-orange-500 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-200'}
        >
          Kuponlar
        </Button>
      </div>

      {activeTab === 'categories' ? (
        <div className="space-y-6">
          <div className="flex justify-end" style={{ marginBottom: '16px' }}>
            <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => {
                  setEditingCategory(null);
                  setCategoryForm({ name: '', description: '', icon: '', color: '', sort_order: 0, is_active: true });
                }} className="bg-primary hover:bg-primary/90 text-white">
                  + Yeni Kategori Oluştur
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto" style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', maxWidth: '400px', width: '90vw' }}>
                <DialogHeader>
                  <DialogTitle style={{ fontSize: '20px', fontWeight: 'bold', color: '#1e293b' }}>{editingCategory ? 'Kategori Düzenle' : 'Yeni Kategori'}</DialogTitle>
                  <DialogDescription style={{ color: '#64748b' }}>Kategori bilgilerini girin</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCategorySubmit} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium" style={{ display: 'block', marginBottom: '8px', color: '#374151' }}>İsim</label>
                    <Input
                      value={categoryForm.name}
                      onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                      required
                      style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', borderRadius: '8px', padding: '12px' }}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium" style={{ display: 'block', marginBottom: '8px', color: '#374151' }}>Açıklama</label>
                    <Input
                      value={categoryForm.description}
                      onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                      style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', borderRadius: '8px', padding: '12px' }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium" style={{ display: 'block', marginBottom: '8px', color: '#374151' }}>İkon</label>
                      <select
                        value={categoryForm.icon}
                        onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mb-2"
                      >
                        <option value="">Seçiniz</option>
                        <option value="🍔">🍔 Burger</option>
                        <option value="🍕">🍕 Pizza</option>
                        <option value="🍝">🍝 Makarna</option>
                        <option value="🍜">🍝 Noodle</option>
                        <option value="🥗">🥗 Salata</option>
                        <option value="🍱">🍱 Bento</option>
                        <option value="🍣">🍣 Sushi</option>
                        <option value="🍤">🍤 Karides</option>
                        <option value="🥩">🥩 Et</option>
                        <option value="🍗">🍗 Tavuk</option>
                        <option value="🍟">🍟 Patates</option>
                        <option value="🌮">🌮 Taco</option>
                        <option value="🌯">🌯 Burrito</option>
                        <option value="🥪">🥪 Sandviç</option>
                        <option value="🥙">🥙 Pide</option>
                        <option value="🧁">🧁 Tatlı</option>
                        <option value="🍰">🍰 Pasta</option>
                        <option value="🍦">🍦 Dondurma</option>
                        <option value="🥤">🥤 İçecek</option>
                        <option value="☕">☕ Kahve</option>
                        <option value="🍵">🍵 Çay</option>
                        <option value="🍺">🍺 Bira</option>
                        <option value="🍷">🍷 Şarap</option>
                        <option value="🍸">🍸 Kokteyl</option>
                        <option value="🥃">🥃 Viski</option>
                        <option value="🍹">🍹 İçecek</option>
                      </select>
                      <Input
                        placeholder="Veya kendi ikonunuzu girin (emoji)"
                        value={categoryForm.icon}
                        onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
                        style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', borderRadius: '8px', padding: '12px' }}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium" style={{ display: 'block', marginBottom: '8px', color: '#374151' }}>Renk</label>
                      <div className="flex gap-2 flex-wrap">
                        {['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#d946ef', '#f43f5e', '#6b7280', '#1e293b'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setCategoryForm({ ...categoryForm, color })}
                            className={`w-8 h-8 rounded-full border-2 ${categoryForm.color === color ? 'border-black ring-2 ring-offset-2' : 'border-gray-300'}`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                      <input
                        type="color"
                        value={categoryForm.color || '#000000'}
                        onChange={(e) => setCategoryForm({ ...categoryForm, color: e.target.value })}
                        className="mt-2 w-full h-10 rounded cursor-pointer"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="submit" style={{ backgroundColor: '#3b82f6', color: '#ffffff', padding: '12px 24px' }}>{editingCategory ? 'Güncelle' : 'Oluştur'}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          <Card style={{ backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <CardHeader style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle style={{ fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>Kategoriler</CardTitle>
                  <CardDescription style={{ color: '#64748b' }}>Toplam {categories.length} kategori</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {selectedCategories.size > 0 && (
                    <Button 
                      variant="destructive" 
                      onClick={handleBulkDeleteCategories}
                      disabled={isDeletingCategoriesBulk}
                      className="bg-red-600 hover:bg-red-700 text-white"
                    >
                      {isDeletingCategoriesBulk ? 'Siliniyor...' : `Seçilenleri Sil (${selectedCategories.size})`}
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent style={{ padding: '24px' }}>
              {categories.length === 0 ? (
                <div className="text-center py-12" style={{ backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '48px' }}>
                  <div style={{ fontSize: '48px', marginBottom: '16px' }}>📁</div>
                  <p style={{ fontSize: '18px', color: '#64748b', marginBottom: '8px' }}>Henüz kategori eklenmemiş</p>
                  <p style={{ color: '#94a3b8', marginBottom: '24px' }}>Menünüzü oluşturmak için ilk kategoriyi ekleyin</p>
                  <Button onClick={() => setCategoryDialogOpen(true)} className="bg-primary hover:bg-primary/90 text-white">
                    İlk Kategoriyi Oluştur
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow style={{ backgroundColor: '#f8fafc' }}>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedCategories.size === categories.length && categories.length > 0}
                            onChange={toggleAllCategories}
                            className="w-4 h-4 rounded border-gray-300"
                          />
                        </label>
                      </TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İsim</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>Sıra</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((category) => (
                      <TableRow key={category.id} style={{ borderBottom: '1px solid #e5e7eb', backgroundColor: selectedCategories.has(category.id) ? '#f0f9ff' : 'transparent' }}>
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={selectedCategories.has(category.id)}
                            onChange={() => toggleCategorySelection(category.id)}
                            className="w-4 h-4 rounded border-gray-300 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="font-medium" style={{ color: '#1e293b' }}>{category.name}</TableCell>
                        <TableCell>{category.sort_order}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => editCategory(category)} className="bg-stone-100 text-stone-700 hover:bg-stone-200 border-stone-200">
                              Düzenle
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleDeleteCategory(category.id)} className="bg-red-50 text-red-600 hover:bg-red-100 border-red-200">
                              Sil
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : activeTab === 'products' ? (
        <div className="space-y-6">
          <div className="flex justify-between items-center gap-2" style={{ marginBottom: '16px' }}>
            <div className="flex items-center gap-2">
              {selectedProducts.size > 0 && (
                <Button 
                  variant="destructive" 
                  onClick={handleBulkDelete}
                  disabled={isDeletingBulk}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isDeletingBulk ? 'Siliniyor...' : `Seçilenleri Sil (${selectedProducts.size})`}
                </Button>
              )}
            </div>
            {branchId ? <MenuImporter branchId={branchId} onImportComplete={() => {
              // Refresh products after import
              fetchData();
            }} /> : <div className="text-sm text-muted-foreground px-4 py-2 bg-stone-100 rounded-lg">Kafe seçilmedi</div>}
          </div>

          <Card style={{ backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <CardHeader style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle style={{ fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>Ürünler</CardTitle>
                  <CardDescription style={{ color: '#64748b' }}>Toplam {products.length} ürün</CardDescription>
                </div>
                {products.length > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedProducts.size === products.length && products.length > 0}
                      onChange={toggleAllProducts}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                    <span className="text-sm text-gray-600">Tümünü Seç</span>
                  </label>
                )}
              </div>
            </CardHeader>
            <CardContent style={{ padding: '24px' }}>
              {products.length === 0 ? (
                <div className="text-center py-12" style={{ backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '48px' }}>
                  <div style={{ fontSize: '48px', marginBottom: '16px' }}>🍔</div>
                  <p style={{ fontSize: '18px', color: '#64748b', marginBottom: '8px' }}>Henüz ürün eklenmemiş</p>
                  <p style={{ color: '#94a3b8', marginBottom: '24px' }}>Akıllı Menü Sihirbazı ile ürün ekleyerek menünüzü oluşturun</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {products.map((product) => (
                    <Card key={product.id} style={{ backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', border: selectedProducts.has(product.id) ? '2px solid #3b82f6' : '1px solid #e5e7eb' }}>
                      <CardContent style={{ padding: '20px' }}>
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={selectedProducts.has(product.id)}
                              onChange={() => toggleProductSelection(product.id)}
                              className="w-4 h-4 rounded border-gray-300 cursor-pointer"
                            />
                            <div className="text-3xl">{(product.icon as string) || '🍽️'}</div>
                            <div>
                              <h3 className="font-semibold text-lg" style={{ color: '#1e293b' }}>{product.name}</h3>
                              <p className="text-sm" style={{ color: '#64748b' }}>{categories.find(c => c.id === product.category_id)?.name || '-'}</p>
                            </div>
                          </div>
                          <Badge style={{ 
                            backgroundColor: product.is_available ? '#10b981' : '#6b7280', 
                            color: '#ffffff',
                            padding: '4px 12px',
                            borderRadius: '9999px',
                            fontSize: '12px'
                          }}>
                            {product.is_available ? 'Mevcut' : 'Tükendi'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between mb-4">
                          <span className="text-2xl font-bold" style={{ color: '#1e293b' }}>{product.price} ₺</span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm" style={{ color: '#64748b' }}>Stok:</span>
                            {product.stock === null ? (
                              <span className="text-sm font-medium" style={{ color: '#64748b' }}>Sınırsız</span>
                            ) : (
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => updateProductStock(product.id, ((product.stock as number) || 0) - 1)}
                                  className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center font-bold"
                                >
                                  -
                                </button>
                                <span className="w-12 text-center font-semibold">{(product.stock as number) || 0}</span>
                                <button 
                                  onClick={() => updateProductStock(product.id, ((product.stock as number) || 0) + 1)}
                                  className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center font-bold"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => editProduct(product)}
                            className="flex-1"
                          >
                            Düzenle
                          </Button>
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => {
                              if (!branchId) return;
                              deleteProduct(branchId, product.id).then(result => {
                                if (result.ok) {
                                  setProducts(products.filter(p => p.id !== product.id));
                                } else {
                                  alert('Ürün silinemedi: ' + result.error.message);
                                }
                              });
                            }}
                            className="text-red-600 hover:bg-red-50 border-red-200"
                          >
                            Sil
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Product Edit Dialog */}
          <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', maxWidth: '600px', width: '90vw' }}>
              <DialogHeader>
                <DialogTitle style={{ fontSize: '20px', fontWeight: 'bold', color: '#1e293b' }}>{editingProduct ? 'Ürün Düzenle' : 'Yeni Ürün'}</DialogTitle>
                <DialogDescription style={{ color: '#64748b' }}>Ürün bilgilerini girin</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleProductSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="name">Ürün Adı</Label>
                  <Input
                    id="name"
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    required
                    placeholder="Örn: Hamburger"
                  />
                </div>
                <div>
                  <Label htmlFor="description">Açıklama</Label>
                  <Input
                    id="description"
                    value={productForm.description}
                    onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                    placeholder="Ürün açıklaması"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="price">Fiyat (₺)</Label>
                    <Input
                      id="price"
                      type="number"
                      step="0.01"
                      value={productForm.price}
                      onChange={(e) => setProductForm({ ...productForm, price: parseFloat(e.target.value) || 0 })}
                      required
                      placeholder="Örn: 50"
                    />
                  </div>
                  <div>
                    <Label htmlFor="category_id">Kategori</Label>
                    <select
                      id="category_id"
                      value={productForm.category_id}
                      onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      required
                    >
                      <option value="">Kategori Seçin</option>
                      {categories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="icon">Emoji İkon</Label>
                  <div className="flex gap-2">
                    <Input
                      id="icon"
                      value={productForm.icon}
                      onChange={(e) => setProductForm({ ...productForm, icon: e.target.value })}
                      placeholder="🍔"
                      maxLength={2}
                      className="text-center text-2xl flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedDefaultImage(null)}
                      className="whitespace-nowrap"
                    >
                      Hazır İkonlar
                    </Button>
                  </div>
                  {selectedDefaultImage === null && (
                    <div className="grid grid-cols-8 gap-2 mt-2 max-h-40 overflow-y-auto">
                      {EMOJI_GALLERY.map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          onClick={() => {
                            setProductForm({ ...productForm, icon: item.emoji });
                            setSelectedDefaultImage(item.emoji);
                          }}
                          className="w-10 h-10 rounded-lg border-2 border-transparent hover:border-primary transition-all flex items-center justify-center text-2xl bg-stone-100 hover:bg-stone-200"
                          title={item.name}
                        >
                          {item.emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <Label htmlFor="image_upload">Görsel Yükle</Label>
                  <div className="flex gap-2">
                    <Input
                      id="image_upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        
                        setIsUploading(true);
                        
                        const result = await uploadFileToStorage(file, branchId || '');
                        setIsUploading(false);
                        
                        if (result.ok) {
                          setProductForm({ ...productForm, image_url: result.url });
                        } else {
                          alert('Görsel yüklenemedi: ' + result.error);
                        }
                      }}
                      disabled={isUploading}
                      className="flex-1"
                    />
                    {isUploading && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
                        Yükleniyor...
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <Label htmlFor="image_url">Görsel URL</Label>
                  <Input
                    id="image_url"
                    value={productForm.image_url}
                    onChange={(e) => setProductForm({ ...productForm, image_url: e.target.value })}
                    placeholder="https://example.com/image.jpg"
                  />
                </div>
                <div>
                  <Label htmlFor="department">Nerede hazırlanıyor?</Label>
                  <select id="department" value={productForm.department} className="h-10 w-full rounded-md border border-input bg-background px-3"
                    onChange={(e) => setProductForm({ ...productForm, department: e.target.value })}>
                    <option value="kitchen">Mutfak</option>
                    <option value="bar">Bar</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="stock">Stok (Boş bırakılırsa sınırsız)</Label>
                    <Input
                      id="stock"
                      type="number"
                      min="0"
                      value={productForm.stock ?? ''}
                      onChange={(e) => setProductForm({ ...productForm, stock: e.target.value === '' ? null : Math.max(0, parseInt(e.target.value) || 0) })}
                      placeholder="Sınırsız için boş bırakın"
                    />
                  </div>
                  <div>
                    <Label htmlFor="sort_order">Sıra</Label>
                    <Input
                      id="sort_order"
                      type="number"
                      value={productForm.sort_order}
                      onChange={(e) => setProductForm({ ...productForm, sort_order: parseInt(e.target.value) || 0 })}
                      placeholder="0"
                    />
                  </div>
                </div>
                <div className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="is_available"
                      checked={productForm.is_available}
                      onChange={(e) => setProductForm({ ...productForm, is_available: e.target.checked })}
                      className="h-4 w-4"
                    />
                    <Label htmlFor="is_available">Mevcut</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="is_featured"
                      checked={productForm.is_featured}
                      onChange={(e) => setProductForm({ ...productForm, is_featured: e.target.checked })}
                      className="h-4 w-4"
                    />
                    <Label htmlFor="is_featured">Öne Çıkan</Label>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" style={{ backgroundColor: '#3b82f6', color: '#ffffff', padding: '12px 24px' }}>
                    {editingProduct ? 'Güncelle' : 'Oluştur'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      ) : activeTab === 'campaigns' ? (
        <div className="space-y-6">
          <div className="flex justify-end" style={{ marginBottom: '16px' }}>
            <Button onClick={() => setCampaignDialogOpen(true)} className="bg-primary hover:bg-primary/90 text-white">
              + Yeni Kampanya Oluştur
            </Button>
          </div>

          <Card style={{ backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <CardHeader style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
              <CardTitle style={{ fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>Kampanyalar</CardTitle>
              <CardDescription style={{ color: '#64748b' }}>Toplam {campaigns.length} kampanya</CardDescription>
            </CardHeader>
            <CardContent style={{ padding: '24px' }}>
              {campaigns.length === 0 ? (
                <div className="text-center py-12" style={{ backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '48px' }}>
                  <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎉</div>
                  <p style={{ fontSize: '18px', color: '#64748b', marginBottom: '8px' }}>Henüz kampanya eklenmemiş</p>
                  <p style={{ color: '#94a3b8', marginBottom: '24px' }}>Kampanyalarla müşterilerinizi cezbetin</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow style={{ backgroundColor: '#f8fafc' }}>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İsim</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İndirim</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>Durum</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {campaigns.map((campaign) => (
                      <TableRow key={campaign.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                        <TableCell className="font-medium" style={{ color: '#1e293b' }}>{campaign.name}</TableCell>
                        <TableCell>{campaign.discount_value}%</TableCell>
                        <TableCell>
                          <Badge style={{ 
                            backgroundColor: campaign.is_active ? '#10b981' : '#6b7280', 
                            color: '#ffffff',
                            padding: '4px 12px',
                            borderRadius: '9999px',
                            fontSize: '12px'
                          }}>
                            {campaign.is_active ? 'Aktif' : 'Pasif'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={() => handleEditCampaign(campaign)} className="bg-white text-stone-700 hover:bg-stone-50 border-stone-300">
                              Düzenle
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleDeleteCampaign(campaign.id)} className="bg-white text-stone-700 hover:bg-stone-50 border-stone-300">
                              Sil
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : activeTab === 'coupons' ? (
        <div className="space-y-6">
          <div className="flex justify-end" style={{ marginBottom: '16px' }}>
            <Button onClick={() => setCouponDialogOpen(true)} className="bg-primary hover:bg-primary/90 text-white">
              + Yeni Kupon Oluştur
            </Button>
          </div>

          <Dialog open={couponDialogOpen} onOpenChange={setCouponDialogOpen}>
            <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Yeni Kupon</DialogTitle>
                <DialogDescription>Müşteri bu kodu sepette girer</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCouponSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="coupon_code">Kupon kodu</Label>
                  <Input id="coupon_code" value={couponForm.code} required maxLength={50} placeholder="Örn: HOSGELDIN"
                    onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="coupon_type">İndirim türü</Label>
                    <select id="coupon_type" value={couponForm.discountType} className="h-10 w-full rounded-md border border-input bg-background px-3"
                      onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value as 'fixed' | 'percentage' })}>
                      <option value="fixed">Tutar (₺)</option>
                      <option value="percentage">Yüzde (%)</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="coupon_value">İndirim</Label>
                    <Input id="coupon_value" type="number" required min="0.01" step="0.01" max={couponForm.discountType === 'percentage' ? 100 : undefined}
                      value={couponForm.discountValue || ''} onChange={(e) => setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label htmlFor="coupon_min">En az sepet tutarı</Label>
                    <Input id="coupon_min" type="number" min="0" step="0.01" placeholder="Yok"
                      value={couponForm.minOrderAmount || ''} onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label htmlFor="coupon_limit">Kullanım sınırı</Label>
                    <Input id="coupon_limit" type="number" min="0" step="1" placeholder="Sınırsız"
                      value={couponForm.usageLimit || ''} onChange={(e) => setCouponForm({ ...couponForm, usageLimit: Number(e.target.value) })} />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit">Kuponu Oluştur</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Card style={{ backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <CardHeader style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
              <CardTitle style={{ fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>Kuponlar</CardTitle>
              <CardDescription style={{ color: '#64748b' }}>Toplam {coupons.length} kupon</CardDescription>
            </CardHeader>
            <CardContent style={{ padding: '24px' }}>
              {coupons.length === 0 ? (
                <div className="text-center py-12" style={{ backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '48px' }}>
                  <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎟️</div>
                  <p style={{ fontSize: '18px', color: '#64748b', marginBottom: '8px' }}>Henüz kupon eklenmemiş</p>
                  <p style={{ color: '#94a3b8', marginBottom: '24px' }}>Kuponlarla müşterilerinizi ödüllendirin</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow style={{ backgroundColor: '#f8fafc' }}>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>Kod</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İndirim</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>Durum</TableHead>
                      <TableHead style={{ color: '#475569', fontWeight: '600' }}>İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {coupons.map((coupon) => (
                      <TableRow key={coupon.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                        <TableCell className="font-medium" style={{ color: '#1e293b' }}>{coupon.code}</TableCell>
                        <TableCell>
                          <Badge variant="outline" style={{ 
                            backgroundColor: coupon.discount_type === 'fixed' ? '#3b82f6' : '#8b5cf6', 
                            color: '#ffffff',
                            padding: '4px 12px',
                            borderRadius: '9999px',
                            fontSize: '12px'
                          }}>
                            {coupon.discount_type === 'fixed' ? 'Sabit' : 'Yüzde'}
                          </Badge>
                          <span className="ml-2">{coupon.discount_type === 'fixed' ? `${coupon.discount_amount} ₺` : `%${coupon.discount_amount}`}</span>
                        </TableCell>
                        <TableCell>
                          <Badge style={{ 
                            backgroundColor: coupon.is_active ? '#10b981' : '#6b7280', 
                            color: '#ffffff',
                            padding: '4px 12px',
                            borderRadius: '9999px',
                            fontSize: '12px'
                          }}>
                            {coupon.is_active ? 'Aktif' : 'Pasif'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="sm" onClick={() => handleDeleteCoupon(coupon.id)} className="bg-white text-stone-700 hover:bg-stone-50 border-stone-300">
                            Sil
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminMenuPage() {
  return (
    <Suspense fallback={<div>Yükleniyor...</div>}>
      <AdminMenuContent />
    </Suspense>
  );
}
