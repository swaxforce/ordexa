'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  checkCoupon, getMenuBySlug, getMenuByToken, placeOrder, MenuProduct, PublicMenu,
} from '@/lib/db/services/customerService';
import { CartLine, cartCount, cartTotals, changeQuantity, formatPrice, matchesSearch, restoreCart } from '@/lib/cart';
import { THEME_COLORS, ThemeColor } from '@/types/cafe';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ServiceFab from './ServiceFab';

const SEARCH_FROM = 8; // daha kısa menüde arama kutusu yer kaplamasın
const cartKey = (token: string) => `ordexa-cart-${token}`;
const ordersKey = (token: string) => `ordexa-orders-${token}`;

function readRecentOrders(token: string): { id: string; number: string }[] {
  try {
    return JSON.parse(localStorage.getItem(ordersKey(token)) || '[]');
  } catch {
    return [];
  }
}

function saveCart(token: string, cart: CartLine[]) {
  try {
    sessionStorage.setItem(cartKey(token), JSON.stringify(cart.map(({ id, quantity }) => ({ id, quantity }))));
  } catch { /* saklanamıyorsa sepet yalnız bu sayfada yaşar */ }
}

function QuantityControl({ name, quantity, color, onChange }: { name: string; quantity: number; color: string; onChange: (delta: number) => void }) {
  if (quantity === 0) {
    return (
      <button type="button" onClick={() => onChange(1)} aria-label={`${name} ekle`}
        className="h-11 px-4 rounded-button text-white font-medium" style={{ backgroundColor: color }}>
        Ekle
      </button>
    );
  }
  return (
    <div className="flex items-center rounded-button border border-border bg-card">
      <button type="button" onClick={() => onChange(-1)} aria-label={`${name} azalt`} className="h-11 w-11 text-xl">−</button>
      <span className="w-6 text-center font-medium" aria-live="polite">{quantity}</span>
      <button type="button" onClick={() => onChange(1)} aria-label={`${name} artır`} className="h-11 w-11 text-xl">+</button>
    </div>
  );
}

function ProductRow({ product, quantity, canOrder, showImage, color, onChange }: {
  product: MenuProduct; quantity: number; canOrder: boolean; showImage: boolean; color: string; onChange: (delta: number) => void;
}) {
  return (
    <li className={`flex gap-4 rounded-card bg-card p-4 shadow-sm ${product.is_available ? '' : 'opacity-60'}`}>
      {showImage && (
        product.image_url
          // eslint-disable-next-line @next/next/no-img-element -- adres herhangi bir siteden olabilir
          ? <img src={product.image_url} alt="" loading="lazy" className="h-20 w-20 flex-shrink-0 rounded-button object-cover" />
          : <div aria-hidden className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-button bg-background text-3xl">{product.icon || '🍽️'}</div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div>
          <h3 className="break-words text-base font-medium">{product.name}</h3>
          {product.description && <p className="line-clamp-2 text-sm text-muted-foreground">{product.description}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium tabular-nums">{formatPrice(product.price)}</span>
          {!product.is_available
            ? <span className="text-sm font-medium text-destructive">Tükendi</span>
            : canOrder && <QuantityControl name={product.name} quantity={quantity} color={color} onChange={onChange} />}
        </div>
      </div>
    </li>
  );
}

export function CustomerMenu({ token, slug }: { token?: string; slug?: string }) {
  const router = useRouter();
  const [menu, setMenu] = useState<PublicMenu | null>(null);
  const [error, setError] = useState<{ message: string; retry: boolean } | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [note, setNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [recentOrders, setRecentOrders] = useState<{ id: string; number: string }[]>([]);

  const load = useCallback(async () => {
    setError(null);
    const result = token ? await getMenuByToken(token) : await getMenuBySlug(slug || '');
    if (result.ok) setMenu(result.data);
    else setError({ message: result.error.message, retry: result.error.code === 'DATABASE_ERROR' });
  }, [token, slug]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (token) setRecentOrders(readRecentOrders(token)); }, [token]);

  // Sayfa yenilenirse sepet kaybolmasın; fiyat ve stok güncel menüden alınır
  useEffect(() => {
    if (!token || !menu) return;
    try {
      const saved: { id: string; quantity: number }[] = JSON.parse(sessionStorage.getItem(cartKey(token)) || '[]');
      setCart((current) => (current.length ? current : restoreCart(saved, menu.products)));
    } catch { /* bozuk ya da erişilemeyen kayıt: boş sepetle başla */ }
  }, [token, menu]);

  const visibleProducts = useMemo(() => {
    if (!menu) return [];
    if (search.trim()) return menu.products.filter((product) => matchesSearch(product, search));
    if (category === 'featured') return menu.products.filter((product) => product.is_featured);
    return category ? menu.products.filter((product) => product.category_id === category) : menu.products;
  }, [menu, category, search]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4 rounded-card bg-card p-8 text-center shadow-sm">
          <h1 className="text-xl font-medium">Menü açılamadı</h1>
          <p className="text-muted-foreground">{error.message}</p>
          {error.retry
            ? <Button onClick={load}>Tekrar dene</Button>
            : <p className="text-sm text-muted-foreground">Masadaki QR kodu yeniden okutun ya da garsondan yardım isteyin.</p>}
        </div>
      </div>
    );
  }

  if (!menu) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4" aria-busy="true" aria-label="Menü yükleniyor">
        <Skeleton className="h-16 w-full" />
        {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
      </div>
    );
  }

  const { branch, settings, table } = menu;
  const color = THEME_COLORS[settings.theme as ThemeColor] || THEME_COLORS.orange;
  const canOrder = Boolean(token && table && settings.ordering);
  const count = cartCount(cart);
  const totals = cartTotals(cart, { taxRate: branch.tax_rate, showTax: branch.show_tax, discount: coupon?.discount });
  const quantityOf = (id: string) => cart.find((line) => line.id === id)?.quantity ?? 0;

  const change = (product: Omit<CartLine, 'quantity'>, delta: number) => {
    const next = changeQuantity(cart, product, delta);
    setCart(next);
    if (token) saveCart(token, next);
    setCoupon(null); // tutar değişti, kupon yeniden hesaplanmalı
    setSubmitError(null);
  };

  const applyCoupon = async () => {
    if (!token || !couponInput.trim()) return;
    setCouponError(null);
    const result = await checkCoupon(token, couponInput, totals.subtotal);
    if (result.ok) setCoupon({ code: couponInput.trim(), discount: Number(result.data.discount) });
    else {
      setCoupon(null);
      setCouponError(result.error.message);
    }
  };

  const submit = async () => {
    if (!token || submitting || count === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    const result = await placeOrder(token, {
      items: cart.map((line) => ({ product_id: line.id, quantity: line.quantity })),
      specialRequests: note,
      couponCode: coupon?.code,
    });
    if (!result.ok) {
      setSubmitError(result.error.message);
      setSubmitting(false);
      return;
    }
    const { order_id, order_number } = result.data;
    saveCart(token, []);
    try {
      const recent = [{ id: order_id, number: order_number }, ...readRecentOrders(token)].slice(0, 5);
      localStorage.setItem(ordersKey(token), JSON.stringify(recent));
    } catch { /* gizli pencerede saklanamayabilir; sipariş yine verildi */ }
    router.push(`/order-status?order_id=${order_id}&table=${token}`);
  };

  const tabs = [
    { id: null, name: 'Tümü' },
    ...(menu.products.some((product) => product.is_featured) ? [{ id: 'featured', name: 'Öne çıkanlar' }] : []),
    ...menu.categories.filter((item) => menu.products.some((product) => product.category_id === item.id)),
  ];

  return (
    <div className={`min-h-screen bg-background text-foreground ${settings.theme === 'dark' ? 'dark' : ''}`}>
      <header className="mx-auto flex max-w-3xl items-center gap-4 px-4 pt-6">
        {branch.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={branch.logo_url} alt="" className="h-14 w-14 rounded-button object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-medium">{branch.name}</h1>
          {(settings.welcome_message || branch.description) && (
            <p className="text-sm text-muted-foreground">{settings.welcome_message || branch.description}</p>
          )}
        </div>
        {table && (
          <span className="flex-shrink-0 rounded-pill border border-border bg-card px-3 py-1 text-sm font-medium">
            {table.name || `Masa ${table.number}`}
          </span>
        )}
      </header>

      {!canOrder && (
        <p className="mx-auto mt-4 max-w-3xl px-4 text-sm text-muted-foreground" role="status">
          {token ? 'İşletme şu anda buradan sipariş almıyor, menüyü inceleyebilirsiniz.'
            : 'Bu adres yalnız menüyü gösterir. Sipariş vermek için masadaki QR kodu okutun.'}
        </p>
      )}

      {recentOrders.length > 0 && (
        <nav aria-label="Siparişlerim" className="mx-auto mt-4 flex max-w-3xl flex-wrap gap-x-4 gap-y-1 px-4 text-sm">
          <span className="text-muted-foreground">Siparişlerim:</span>
          {recentOrders.map((order) => (
            <Link key={order.id} className="underline" href={`/order-status?order_id=${order.id}&table=${token}`}>
              #{order.number.split('-').pop()}
            </Link>
          ))}
        </nav>
      )}

      <div className="sticky top-0 z-30 mt-4 border-b border-border bg-background">
        <div className="mx-auto flex max-w-3xl gap-2 overflow-x-auto px-4 py-3">
          {tabs.map((tab) => {
            const active = category === tab.id && !search.trim();
            return (
              <button key={tab.id ?? 'all'} type="button" aria-pressed={active} onClick={() => { setCategory(tab.id); setSearch(''); }}
                className={`h-11 flex-shrink-0 rounded-button border px-4 font-medium ${active ? 'border-transparent text-white' : 'border-border bg-card'}`}
                style={active ? { backgroundColor: color } : undefined}>
                {tab.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 pb-32 pt-6">
        {menu.products.length >= SEARCH_FROM && (
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Menüde ara"
            placeholder="Menüde ara" className="mb-6 h-12 bg-card text-base" />
        )}
        {menu.campaigns.length > 0 && category === null && !search.trim() && (
          <ul className="mb-6 flex gap-4 overflow-x-auto pb-2">
            {menu.campaigns.map((campaign) => (
              <li key={campaign.id} className="w-72 flex-shrink-0 rounded-card border border-border bg-card p-4">
                <h2 className="font-medium">{campaign.icon} {campaign.title}</h2>
                {campaign.description && <p className="text-sm text-muted-foreground">{campaign.description}</p>}
              </li>
            ))}
          </ul>
        )}
        {visibleProducts.length === 0
          ? <p className="py-12 text-center text-muted-foreground">{search.trim() ? 'Aramanıza uyan ürün yok.' : 'Menü henüz hazırlanıyor.'}</p>
          : (
            <ul className="grid gap-4 md:grid-cols-2">
              {visibleProducts.map((product) => (
                <ProductRow key={product.id} product={product} quantity={quantityOf(product.id)} canOrder={canOrder}
                  showImage={settings.show_images} color={color} onChange={(delta) => change(product, delta)} />
              ))}
            </ul>
          )}
      </div>

      {token && table && <ServiceFab token={token} settings={settings} color={color} raised={count > 0} />}

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card p-4">
          <button type="button" onClick={() => setCartOpen(true)} style={{ backgroundColor: color }}
            className="mx-auto flex h-12 w-full max-w-3xl items-center justify-between rounded-button px-4 font-medium text-white">
            <span>Sepeti gör ({count})</span>
            <span className="tabular-nums">{formatPrice(totals.total)}</span>
          </button>
        </div>
      )}

      <Dialog open={cartOpen && count > 0} onOpenChange={setCartOpen}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Sepetiniz</DialogTitle>
            <DialogDescription>{table?.name || `Masa ${table?.number}`} için sipariş</DialogDescription>
          </DialogHeader>
          <ul className="space-y-3">
            {cart.map((line) => (
              <li key={line.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{line.name}</p>
                  <p className="text-sm tabular-nums text-muted-foreground">{formatPrice(line.price * line.quantity)}</p>
                </div>
                <QuantityControl name={line.name} quantity={line.quantity} color={color} onChange={(delta) => change(line, delta)} />
              </li>
            ))}
          </ul>

          <label className="block space-y-1 text-sm font-medium">
            <span>Notunuz (isteğe bağlı)</span>
            <Textarea value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} placeholder="Örn: az şekerli olsun" />
          </label>

          <div className="space-y-1">
            <label htmlFor="coupon" className="text-sm font-medium">Kupon kodu (isteğe bağlı)</label>
            <div className="flex gap-2">
              <Input id="coupon" value={couponInput} autoCapitalize="characters"
                onChange={(e) => { setCouponInput(e.target.value); setCoupon(null); setCouponError(null); }} />
              <Button type="button" variant="outline" onClick={applyCoupon} disabled={!couponInput.trim()}>Uygula</Button>
            </div>
            {couponError && <p role="alert" className="text-sm text-destructive">{couponError}</p>}
          </div>

          <dl className="space-y-1 border-t border-border pt-3 text-sm">
            {(totals.discount > 0 || totals.tax > 0) && (
              <div className="flex justify-between"><dt>Ara toplam</dt><dd className="tabular-nums">{formatPrice(totals.subtotal)}</dd></div>
            )}
            {totals.discount > 0 && <div className="flex justify-between"><dt>İndirim</dt><dd className="tabular-nums">−{formatPrice(totals.discount)}</dd></div>}
            {totals.tax > 0 && <div className="flex justify-between"><dt>KDV (%{branch.tax_rate})</dt><dd className="tabular-nums">{formatPrice(totals.tax)}</dd></div>}
            <div className="flex justify-between text-base font-medium"><dt>Toplam</dt><dd className="tabular-nums">{formatPrice(totals.total)}</dd></div>
          </dl>

          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <button type="button" onClick={submit} disabled={submitting} style={{ backgroundColor: color }}
            className="h-12 w-full rounded-button font-medium text-white disabled:opacity-60">
            {submitting ? 'Gönderiliyor...' : 'Siparişi gönder'}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
