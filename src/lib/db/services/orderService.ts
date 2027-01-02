import { createClient } from '@/lib/supabase/client';
import { ServiceResult } from '../types';
import { ORDER_STATUSES } from '../validators/order.schema';

/** Yönetim ekranlarının kullandığı sipariş işlemleri. Yetkiyi RLS denetler. */

export interface OrderItemDisplay {
  id: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  product_id: string | null;
  product_name: string;
  product_department: string;
  status: string;
  special_instructions: string | null;
}

export interface OrderAdminSelect {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  discount_amount: number;
  tax_amount: number;
  final_amount: number;
  payment_status: string;
  payment_method: string | null;
  special_requests: string | null;
  table_id: string | null;
  table_label: string;
  created_at: string;
  completed_at: string | null;
  items: OrderItemDisplay[];
}

const CLOSED = [ORDER_STATUSES.COMPLETED, ORDER_STATUSES.CANCELLED] as string[];

const ORDER_COLUMNS = `
  id, order_number, status, total_amount, discount_amount, tax_amount, final_amount,
  payment_status, payment_method, special_requests, table_id, created_at, completed_at,
  tables (table_number, name),
  order_items (
    id, quantity, unit_price, total_price, product_id, product_department, status, special_instructions,
    products (name)
  )
`;

export const isOrderOpen = (order: { status: string }) => !CLOSED.includes(order.status);

function toOrder(row: any): OrderAdminSelect {
  const { tables, order_items, ...order } = row;
  return {
    ...order,
    table_label: tables ? tables.name || `Masa ${tables.table_number}` : 'Masa yok',
    items: (order_items || []).map(({ products, ...item }: any) => ({
      ...item,
      product_name: products?.name || 'Ürün',
      product_department: item.product_department || 'kitchen',
    })),
  };
}

const fail = (message: string, error: { message?: string } | null): { ok: false; error: any } => {
  console.error(message, error?.message);
  return { ok: false, error: { code: 'DATABASE_ERROR', message, details: error?.message } };
};

/** Açık (kapanmamış) siparişler */
export async function getOpenOrders(branchId: string): Promise<ServiceResult<OrderAdminSelect[]>> {
  const { data, error } = await createClient()
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('branch_id', branchId)
    .is('deleted_at', null)
    .not('status', 'in', `(${CLOSED.join(',')})`)
    .order('created_at', { ascending: false });
  if (error) return fail('Siparişler yüklenemedi', error);
  return { ok: true, data: (data || []).map(toOrder) };
}

/** Kapanmış siparişler, en yeniler önce. `since` verilirse o andan sonra kapananlar. */
export async function getClosedOrders(
  branchId: string,
  { limit = 100, since }: { limit?: number; since?: Date } = {}
): Promise<ServiceResult<OrderAdminSelect[]>> {
  let query = createClient()
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('branch_id', branchId)
    .is('deleted_at', null)
    .in('status', CLOSED);
  if (since) query = query.gte('completed_at', since.toISOString());

  const { data, error } = await query.order('completed_at', { ascending: false }).limit(limit);
  if (error) return fail('Geçmiş siparişler yüklenemedi', error);
  return { ok: true, data: (data || []).map(toOrder) };
}

export async function updateOrderStatusForCafe(branchId: string, orderId: string, status: string): Promise<ServiceResult<void>> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('orders')
    .update({ status })
    .eq('branch_id', branchId)
    .eq('id', orderId)
    .select('id');
  if (error || !data?.length) return fail('Sipariş durumu güncellenemedi', error);

  // Garson ekranı kalem durumunu gösterir; sipariş ilerleyince kalemler geride kalmasın
  const itemStatus = status === ORDER_STATUSES.PREPARING ? 'preparing'
    : status === ORDER_STATUSES.READY || status === ORDER_STATUSES.SERVED ? 'ready' : null;
  if (itemStatus) {
    await supabase.from('order_items').update({ status: itemStatus }).eq('order_id', orderId).neq('status', 'ready');
  }
  return { ok: true, data: undefined };
}

/**
 * Mutfak ya da bar yalnız kendi kalemlerini ilerletir. Sipariş, bütün
 * kalemler hazır olunca "hazır" olur; biri bitirince diğerininki bitmiş sayılmaz.
 */
export async function advanceOrderItems(
  branchId: string, order: OrderAdminSelect, itemIds: string[], status: 'preparing' | 'ready'
): Promise<ServiceResult<void>> {
  const supabase = createClient();
  const { error } = await supabase.from('order_items').update({ status }).eq('branch_id', branchId).in('id', itemIds);
  if (error) return fail('Sipariş güncellenemedi', error);

  const { data: items, error: readError } = await supabase.from('order_items').select('status').eq('order_id', order.id);
  if (readError) return fail('Sipariş güncellenemedi', readError);
  const next = items.every((item) => item.status === 'ready') ? ORDER_STATUSES.READY : ORDER_STATUSES.PREPARING;
  if (next === order.status) return { ok: true, data: undefined };

  const { error: orderError } = await supabase
    .from('orders').update({ status: next }).eq('branch_id', branchId).eq('id', order.id)
    .in('status', [ORDER_STATUSES.PENDING, ORDER_STATUSES.CONFIRMED, ORDER_STATUSES.PREPARING]);
  if (orderError) return fail('Sipariş durumu güncellenemedi', orderError);
  return { ok: true, data: undefined };
}

export async function moveOrderToTable(branchId: string, orderId: string, tableId: string): Promise<ServiceResult<void>> {
  const { data, error } = await createClient()
    .from('orders')
    .update({ table_id: tableId })
    .eq('branch_id', branchId)
    .eq('id', orderId)
    .select('id');
  if (error || !data?.length) return fail('Masa değiştirilemedi', error);
  return { ok: true, data: undefined };
}

/** Ödemeyi işler, siparişi kapatır ve aylık ciroya ekler (tek veritabanı işlemi). */
export async function closeOrder(orderId: string, paymentMethod: 'cash' | 'card'): Promise<ServiceResult<void>> {
  const { error } = await createClient().rpc('close_order', { p_order_id: orderId, p_payment_method: paymentMethod });
  if (error) return fail('Hesap kapatılamadı', error);
  return { ok: true, data: undefined };
}

/** Kalem adedini azaltır; 0 kalemi çıkarır. Tutarları veritabanı yeniden hesaplar. */
export async function setOrderItemQuantity(itemId: string, quantity: number): Promise<ServiceResult<void>> {
  const { error } = await createClient().rpc('set_order_item_quantity', { p_item_id: itemId, p_quantity: quantity });
  if (error) return fail('Sipariş güncellenemedi', error);
  return { ok: true, data: undefined };
}

/** Listeden kaldırır; kayıt veritabanında kalır. */
export async function bulkDeleteOrders(branchId: string, orderIds: string[]): Promise<ServiceResult<void>> {
  const { error } = await createClient()
    .from('orders')
    .update({ deleted_at: new Date().toISOString() })
    .eq('branch_id', branchId)
    .in('id', orderIds);
  if (error) return fail('Siparişler silinemedi', error);
  return { ok: true, data: undefined };
}

export interface TableWithOccupancy {
  id: string;
  table_number: string;
  name: string | null;
  capacity: number;
  is_occupied: boolean;
  open_order_count: number;
  current_amount: number;
}

/** Açık siparişi olan ya da elle "dolu" işaretlenen masa doludur. */
export async function getTablesWithOccupancyByCafe(branchId: string): Promise<ServiceResult<TableWithOccupancy[]>> {
  const supabase = createClient();
  const [tables, orders] = await Promise.all([
    supabase
      .from('tables')
      .select('id, table_number, name, capacity, is_occupied')
      .eq('branch_id', branchId)
      .eq('is_active', true)
      .is('archived_at', null),
    supabase
      .from('orders')
      .select('table_id, final_amount')
      .eq('branch_id', branchId)
      .is('deleted_at', null)
      .not('status', 'in', `(${CLOSED.join(',')})`),
  ]);
  if (tables.error || orders.error) return fail('Masalar yüklenemedi', tables.error || orders.error);

  const result = (tables.data || []).map((table) => {
    const open = (orders.data || []).filter((order) => order.table_id === table.id);
    return {
      ...table,
      is_occupied: table.is_occupied || open.length > 0,
      open_order_count: open.length,
      current_amount: open.reduce((sum, order) => sum + Number(order.final_amount), 0),
    };
  });
  return { ok: true, data: result.sort((a, b) => a.table_number.localeCompare(b.table_number, 'tr', { numeric: true })) };
}

export async function getMonthlyRevenueByCafe(branchId: string, limit = 12): Promise<ServiceResult<any[]>> {
  const { data, error } = await createClient()
    .from('monthly_revenue')
    .select('*')
    .eq('branch_id', branchId)
    .order('year', { ascending: false })
    .order('month', { ascending: false })
    .limit(limit);
  if (error) return fail('Aylık ciro yüklenemedi', error);
  return { ok: true, data: data || [] };
}
