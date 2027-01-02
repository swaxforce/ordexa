import { createClient } from '@/lib/supabase/client';
import { ServiceResult } from '../types';

/**
 * Müşteri (girişsiz) işlemleri. Tablolara doğrudan erişim yoktur; her şey
 * masanın gizli QR anahtarını isteyen veritabanı fonksiyonlarından geçer.
 */

export interface MenuProduct {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  icon: string | null;
  category_id: string | null;
  is_featured: boolean;
  is_available: boolean;
}

export interface PublicMenu {
  branch: {
    name: string;
    slug: string;
    description: string | null;
    logo_url: string | null;
    tax_rate: number;
    show_tax: boolean;
  };
  settings: {
    ordering: boolean;
    waiter_call: boolean;
    bill_request: boolean;
    bill_request_type: 'cash' | 'card' | 'both';
    feedback: boolean;
    show_images: boolean;
    theme: string;
    welcome_message: string;
  };
  /** Yalnız masadaki güncel QR ile açılınca dolu gelir */
  table: { number: string; name: string | null } | null;
  categories: { id: string; name: string }[];
  products: MenuProduct[];
  campaigns: { id: string; title: string; description: string | null; image_url: string | null; icon: string | null }[];
}

export interface PublicOrder {
  order_number: string;
  status: string;
  total_amount: number;
  discount_amount: number;
  tax_amount: number;
  final_amount: number;
  created_at: string;
  feedback: boolean;
  reviewed: boolean;
  items: { name: string; quantity: number; total_price: number }[];
}

const MESSAGES: Record<string, string> = {
  not_found: 'Geçersiz veya kullanım dışı QR kod',
  invalid_table: 'Geçersiz veya kullanım dışı QR kod',
  inactive: 'Bu işletme şu anda hizmet vermiyor',
  ordering_closed: 'İşletme şu anda sipariş kabul etmiyor',
  invalid_items: 'Sepetteki bazı ürünler artık menüde yok, lütfen sayfayı yenileyin',
  invalid_coupon: 'Kupon geçersiz, süresi dolmuş ya da bu tutarda kullanılamıyor',
  too_many_orders: 'Bu masadan kısa sürede çok fazla sipariş geldi, lütfen garsona danışın',
  service_closed: 'Bu hizmet şu anda kapalı',
  not_allowed: 'Bu sipariş henüz değerlendirilemez',
  invalid_rating: 'Lütfen 1 ile 5 arasında puan verin',
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

function unwrap<T>(data: unknown, error: { message: string } | null): ServiceResult<T> {
  if (error) {
    console.error('Supabase:', error.message);
    return { ok: false, error: { code: 'DATABASE_ERROR', message: 'Bağlantı kurulamadı, lütfen tekrar deneyin' } };
  }
  const body = data as { error?: string; product?: string } | null;
  if (!body) return { ok: false, error: { code: 'NOT_FOUND', message: 'Kayıt bulunamadı' } };
  if (body.error) {
    const message = body.error === 'out_of_stock'
      ? `${body.product} için yeterli stok yok`
      : MESSAGES[body.error] || 'İşlem tamamlanamadı';
    return { ok: false, error: { code: 'ORDER_REJECTED', message, details: body.error } };
  }
  return { ok: true, data: body as T };
}

const notFound = { ok: false, error: { code: 'NOT_FOUND', message: MESSAGES.not_found } } as const;

export async function getMenuByToken(token: string): Promise<ServiceResult<PublicMenu>> {
  if (!isUuid(token)) return notFound;
  const { data, error } = await createClient().rpc('get_public_menu', { p_table_token: token });
  return unwrap(data, error);
}

export async function getMenuBySlug(slug: string): Promise<ServiceResult<PublicMenu>> {
  const { data, error } = await createClient().rpc('get_public_menu', { p_branch_slug: slug });
  return unwrap(data, error);
}

export async function placeOrder(token: string, input: {
  items: { product_id: string; quantity: number }[];
  specialRequests?: string;
  couponCode?: string;
}): Promise<ServiceResult<{ order_id: string; order_number: string }>> {
  const { data, error } = await createClient().rpc('place_order', {
    p_table_token: token,
    p_items: input.items,
    p_special_requests: input.specialRequests || undefined,
    p_coupon_code: input.couponCode || undefined,
  });
  return unwrap(data, error);
}

export async function checkCoupon(token: string, code: string, subtotal: number): Promise<ServiceResult<{ discount: number }>> {
  const { data, error } = await createClient().rpc('check_coupon', { p_table_token: token, p_code: code, p_subtotal: subtotal });
  return unwrap(data, error);
}

export async function getOrderStatus(orderId: string): Promise<ServiceResult<PublicOrder>> {
  if (!isUuid(orderId)) return { ok: false, error: { code: 'NOT_FOUND', message: 'Sipariş bulunamadı' } };
  const { data, error } = await createClient().rpc('get_order_status', { p_order_id: orderId });
  return unwrap(data, error);
}

export type ServiceType = 'waiter' | 'bill_cash' | 'bill_card';

export async function requestService(token: string, type: ServiceType): Promise<ServiceResult<void>> {
  const { data, error } = await createClient().rpc('request_service', { p_table_token: token, p_type: type });
  return unwrap(data, error);
}

export async function submitReview(orderId: string, rating: number, comment: string): Promise<ServiceResult<void>> {
  const { data, error } = await createClient().rpc('submit_review', {
    p_order_id: orderId, p_rating: rating, p_comment: comment || undefined,
  });
  return unwrap(data, error);
}
