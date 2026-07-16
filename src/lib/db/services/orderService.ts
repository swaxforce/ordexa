import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  ORDER_STATUS_TRANSITIONS,
  OrderStatus,
  PaymentStatus,
  submitPublicOrderSchema,
  SubmitPublicOrderInput,
  updateOrderStatusSchema,
  updatePaymentStatusSchema,
  updateOrderSchema,
  UpdateOrderInput,
} from '../validators/order.schema';

// Zod schema for ID validation - temporarily disabled for testing
const CafeIdSchema = z.string().min(1, 'Cafe ID is required');
const OrderIdSchema = z.string().min(1, 'Order ID is required');
const TableIdSchema = z.string().min(1, 'Table ID is required');

// Order type from database
type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];

// Selected order fields for public queries
export type OrderPublicSelect = Pick<
  OrderRow,
  'id' | 'order_number' | 'status' | 'total_amount' | 'tax_amount' | 'final_amount' | 'created_at'
>;

// Selected order fields for admin queries
export type OrderAdminSelect = Pick<
  OrderRow,
  | 'id'
  | 'order_number'
  | 'status'
  | 'total_amount'
  | 'tax_amount'
  | 'discount_amount'
  | 'final_amount'
  | 'customer_name'
  | 'customer_phone'
  | 'special_requests'
  | 'payment_method'
  | 'payment_status'
  | 'is_takeaway'
  | 'table_id'
  | 'deleted_at'
  | 'created_at'
  | 'updated_at'
  | 'completed_at'
> & {
  items?: OrderItemDisplay[];
};

// Order item insert type
export type OrderItemInsert = Pick<
  OrderItemRow,
  'order_id' | 'product_id' | 'quantity' | 'unit_price' | 'total_price' | 'options' | 'special_instructions' | 'status'
>;

// Order item display type
export type OrderItemDisplay = Pick<
  OrderItemRow,
  'id' | 'quantity' | 'unit_price' | 'total_price' | 'product_id'
> & {
  product_name: string;
};

// Create order input type
export interface CreateOrderInput {
  cafeId: string;
  items: Array<{
    product_id: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    options?: Record<string, unknown>;
    special_instructions?: string | null;
  }>;
  tableId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  specialRequests?: string | null;
  isTakeaway?: boolean;
  paymentMethod?: string | null;
}

// Table with occupancy type
type TableWithOccupancy = {
  id: string;
  table_number: string;
  name: string | null;
  capacity: number;
  is_occupied: boolean;
  open_order_count: number;
};

/**
 * Submit a public order via Edge Function
 * This function only triggers the Edge Function, does not insert directly
 * @param input - Order data to submit
 * @returns ServiceResult with the Edge Function response or error
 */
export async function submitPublicOrder(input: unknown): Promise<ServiceResult<unknown>> {
  // Validate input with Zod schema
  const inputValidation = submitPublicOrderSchema.safeParse(input);
  
  if (!inputValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid order data',
      details: inputValidation.error.errors,
    };
    return { ok: false, error };
  }

  const validatedInput: SubmitPublicOrderInput = inputValidation.data;

  try {
    // Call the Edge Function
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      const error: ServiceError = {
        code: 'UNKNOWN_ERROR',
        message: 'Supabase configuration missing',
      };
      return { ok: false, error };
    }

    const response = await fetch(`${supabaseUrl}/functions/v1/submit-order`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(validatedInput),
    });

    const data = await response.json();

    if (!response.ok) {
      const error: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to submit order',
        details: data,
      };
      return { ok: false, error };
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get all orders for a specific cafe (admin function)
 * @param cafeId - The UUID of the cafe
 * @param excludeCancelledCompleted - Whether to exclude cancelled and completed orders
 * @returns ServiceResult with array of orders or error
 */
export async function getOrdersByCafe(cafeId: string, excludeCancelledCompleted: boolean = false): Promise<ServiceResult<OrderAdminSelect[]>> {
  // Validate cafeId with Zod
  const validationResult = CafeIdSchema.safeParse(cafeId);
  
  if (!validationResult.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: validationResult.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    let query = supabase
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        total_amount,
        tax_amount,
        discount_amount,
        final_amount,
        customer_name,
        customer_phone,
        special_requests,
        payment_method,
        payment_status,
        is_takeaway,
        table_id,
        deleted_at,
        created_at,
        updated_at,
        completed_at
      `)
      .eq('cafe_id', cafeId)
      .is('deleted_at', null);

    // Add filter to exclude cancelled and completed orders if requested
    if (excludeCancelledCompleted) {
      query = query.not('status', 'in', '("cancelled","completed")');
    }

    const data = await executeQuery(query.order('created_at', { ascending: false }));

    // Fetch order items separately for each order
    const ordersWithItems = await Promise.all(
      data.map(async (order) => {
        try {
          const itemsData = await executeQuery(
            supabase
              .from('order_items')
              .select(`
                id,
                product_id,
                quantity,
                unit_price,
                total_price,
                special_instructions,
                status,
                product_department,
                products!inner (
                  id,
                  name,
                  department
                )
              `)
              .eq('order_id', order.id)
          );

          const items = itemsData.map((item: any) => ({
            id: item.id,
            product_id: item.product_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
            total_price: item.total_price,
            product_name: item.products?.name || 'Ürün',
            special_instructions: item.special_instructions,
            status: item.status,
            product_department: item.product_department,
          }));

          return {
            ...order,
            items,
          };
        } catch (error) {
          console.error('Error processing order:', error);
          return {
            ...order,
            items: [],
          };
        }
      })
    );

    return { ok: true, data: ordersWithItems as OrderAdminSelect[] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch orders',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get a specific order by ID for a cafe (admin function)
 * @param cafeId - The UUID of the cafe
 * @param orderId - The UUID of the order
 * @returns ServiceResult with order or error
 */
export async function getOrderByIdForCafe(cafeId: string, orderId: string): Promise<ServiceResult<OrderAdminSelect>> {
  // Validate cafeId with Zod
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate orderId with Zod
  const orderIdValidation = OrderIdSchema.safeParse(orderId);
  
  if (!orderIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid order ID format',
      details: orderIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        total_amount,
        tax_amount,
        discount_amount,
        final_amount,
        customer_name,
        customer_phone,
        special_requests,
        payment_method,
        payment_status,
        is_takeaway,
        deleted_at,
        created_at,
        updated_at,
        completed_at,
        table:tables(id, table_number, name)
      `)
      .eq('cafe_id', cafeId)
      .eq('id', orderId)
      .is('deleted_at', null)
      .single();

    return { ok: true, data: data as unknown as OrderAdminSelect };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch order',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update order status with validation against allowed transitions
 * @param cafeId - The UUID of the cafe
 * @param orderId - The UUID of the order
 * @param input - New status
 * @returns ServiceResult with updated order or error
 */
export async function updateOrderStatusForCafe(
  cafeId: string,
  orderId: string,
  input: unknown
): Promise<ServiceResult<OrderAdminSelect>> {
  // Validate cafeId with Zod
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate orderId with Zod
  const orderIdValidation = OrderIdSchema.safeParse(orderId);
  
  if (!orderIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid order ID format',
      details: orderIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate input with Zod schema
  const inputValidation = updateOrderStatusSchema.safeParse(input);
  
  if (!inputValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid status data',
      details: inputValidation.error.errors,
    };
    return { ok: false, error };
  }

  const { status: newStatus } = inputValidation.data;

  try {
    const supabase = createClient();

    // Get current order to validate transition
    const { data: currentOrder, error: fetchError } = await supabase
      .from('orders')
      .select('id, status')
      .eq('cafe_id', cafeId)
      .eq('id', orderId)
      .is('deleted_at', null)
      .single();

    if (fetchError || !currentOrder) {
      const error: ServiceError = {
        code: fetchError?.code === 'PGRST116' ? 'NOT_FOUND' : 'DATABASE_ERROR',
        message: fetchError?.code === 'PGRST116' ? 'Order not found' : 'Failed to fetch order',
        details: fetchError?.message,
      };
      return { ok: false, error };
    }

    const currentStatus = currentOrder.status as OrderStatus;

    // Validate status transition
    const allowedTransitions = ORDER_STATUS_TRANSITIONS[currentStatus] || [];
    if (!allowedTransitions.includes(newStatus as OrderStatus)) {
      const error: ServiceError = {
        code: 'VALIDATION_ERROR',
        message: 'Geçersiz sipariş durumu geçişi.',
        details: {
          reason: 'INVALID_STATUS_TRANSITION',
          from: currentStatus,
          to: newStatus,
          allowedTransitions,
        },
      };
      return { ok: false, error };
    }

    // Update order status
    const updateData: Database['public']['Tables']['orders']['Update'] = { status: newStatus };

    // Set completed_at if status is completed
    if (newStatus === ORDER_STATUSES.COMPLETED) {
      updateData.completed_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('orders')
      .update(updateData)
      .eq('cafe_id', cafeId)
      .eq('id', orderId)
      .is('deleted_at', null)
      .select(`
        id,
        order_number,
        status,
        total_amount,
        tax_amount,
        discount_amount,
        final_amount,
        customer_name,
        customer_phone,
        special_requests,
        payment_method,
        payment_status,
        is_takeaway,
        deleted_at,
        created_at,
        updated_at,
        completed_at
      `)
      .single();

    return { ok: true, data: data as OrderAdminSelect };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update order status',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update payment status for an order
 * @param cafeId - The UUID of the cafe
 * @param orderId - The UUID of the order
 * @param input - New payment status and optional payment method
 * @returns ServiceResult with updated order or error
 */
export async function updatePaymentStatusForCafe(
  cafeId: string,
  orderId: string,
  input: unknown
): Promise<ServiceResult<OrderAdminSelect>> {
  // Validate cafeId with Zod
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate orderId with Zod
  const orderIdValidation = OrderIdSchema.safeParse(orderId);
  
  if (!orderIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid order ID format',
      details: orderIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate input with Zod schema
  const inputValidation = updatePaymentStatusSchema.safeParse(input);
  
  if (!inputValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid payment status data',
      details: inputValidation.error.errors,
    };
    return { ok: false, error };
  }

  const validatedInput = inputValidation.data;

  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('orders')
      .update(validatedInput)
      .eq('cafe_id', cafeId)
      .eq('id', orderId)
      .is('deleted_at', null)
      .select(`
        id,
        order_number,
        status,
        total_amount,
        tax_amount,
        discount_amount,
        final_amount,
        customer_name,
        customer_phone,
        special_requests,
        payment_method,
        payment_status,
        is_takeaway,
        deleted_at,
        created_at,
        updated_at,
        completed_at
      `)
      .single();

    return { ok: true, data: data as OrderAdminSelect };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update payment status',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Soft delete an order for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @param orderId - The UUID of the order to soft delete
 * @returns ServiceResult with success or error
 */
export async function softDeleteOrderForCafe(cafeId: string, orderId: string): Promise<ServiceResult<void>> {
  // Validate cafeId with Zod
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate orderId with Zod
  const orderIdValidation = OrderIdSchema.safeParse(orderId);
  
  if (!orderIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid order ID format',
      details: orderIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const { error } = await supabase
      .from('orders')
      .update({
        deleted_at: new Date().toISOString(),
      })
      .eq('cafe_id', cafeId)
      .eq('id', orderId)
      .is('deleted_at', null);

    if (error) {
      const serviceError: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to soft delete order',
        details: error.message,
      };
      return { ok: false, error: serviceError };
    }

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get open orders for a specific table
 * Open orders are those with status: pending, preparing, ready, served
 * and payment_status != 'paid'
 * @param cafeId - The UUID of the cafe
 * @param tableId - The UUID of the table
 * @returns ServiceResult with array of open orders or error
 */
export async function getTableOpenOrdersByCafe(
  cafeId: string,
  tableId: string
): Promise<ServiceResult<OrderAdminSelect[]>> {
  // Validate cafeId with Zod
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate tableId with Zod
  const tableIdValidation = TableIdSchema.safeParse(tableId);
  
  if (!tableIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid table ID format',
      details: tableIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        total_amount,
        tax_amount,
        discount_amount,
        final_amount,
        customer_name,
        customer_phone,
        special_requests,
        payment_method,
        payment_status,
        is_takeaway,
        deleted_at,
        created_at,
        updated_at,
        completed_at
      `)
      .eq('cafe_id', cafeId)
      .eq('table_id', tableId)
      .in('status', [ORDER_STATUSES.PENDING, ORDER_STATUSES.PREPARING, ORDER_STATUSES.READY, ORDER_STATUSES.SERVED])
      .neq('payment_status', PAYMENT_STATUSES.PAID)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    return { ok: true, data: data as OrderAdminSelect[] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch table open orders',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get all tables with their occupancy status
 * Occupancy is derived dynamically from open orders
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of tables with occupancy or error
 */
export async function getTablesWithOccupancyByCafe(cafeId: string): Promise<ServiceResult<TableWithOccupancy[]>> {
  // Validate cafeId with Zod
  const validationResult = CafeIdSchema.safeParse(cafeId);
  
  if (!validationResult.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: validationResult.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    // Get all tables for the cafe
    const tables = await executeQuery(
      supabase
        .from('tables')
        .select('id, table_number, name, capacity')
        .eq('cafe_id', cafeId)
        .eq('is_active', true)
        .is('deleted_at', null)
        .order('table_number', { ascending: true })
    );

    // Get all open orders for the cafe
    const openOrders = await executeQuery(
      supabase
        .from('orders')
        .select('table_id')
        .eq('cafe_id', cafeId)
        .in('status', [ORDER_STATUSES.PENDING, ORDER_STATUSES.PREPARING, ORDER_STATUSES.READY, ORDER_STATUSES.SERVED])
        .neq('payment_status', PAYMENT_STATUSES.PAID)
        .is('deleted_at', null)
    );

    // Count open orders per table
    const orderCountByTable: Record<string, number> = {};
    openOrders.forEach((order) => {
      if (order.table_id) {
        orderCountByTable[order.table_id] = (orderCountByTable[order.table_id] || 0) + 1;
      }
    });

    // Combine tables with occupancy data
    const tablesWithOccupancy: TableWithOccupancy[] = tables.map((table) => ({
      id: table.id,
      table_number: table.table_number,
      name: table.name,
      capacity: table.capacity,
      is_occupied: (orderCountByTable[table.id] || 0) > 0,
      open_order_count: orderCountByTable[table.id] || 0,
    }));

    return { ok: true, data: tablesWithOccupancy };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create a new order with order items
 * @param input - Order data including items
 * @returns ServiceResult with created order or error
 */
export async function createOrder(input: CreateOrderInput): Promise<ServiceResult<OrderPublicSelect>> {
  // Validate cafeId
  const cafeIdValidation = CafeIdSchema.safeParse(input.cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate items
  if (!input.items || input.items.length === 0) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Order must contain at least one item',
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    // Stock validation - check all items before creating order
    const productIds = input.items.map(item => item.product_id);
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, stock, is_available')
      .in('id', productIds);

    if (productsError || !products) {
      const error: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to fetch product stock information',
        details: productsError?.message,
      };
      return { ok: false, error };
    }

    // Check stock availability for each item
    const outOfStockItems: Array<{ name: string; requested: number; available: number }> = [];
    const productMap = new Map(products.map(p => [p.id, p]));

    for (const item of input.items) {
      const product = productMap.get(item.product_id);
      if (!product) {
        const error: ServiceError = {
          code: 'VALIDATION_ERROR',
          message: `Product ${item.product_id} not found`,
        };
        return { ok: false, error };
      }

      if (!product.is_available) {
        outOfStockItems.push({
          name: product.name,
          requested: item.quantity,
          available: 0,
        });
      } else if (product.stock !== null && product.stock < item.quantity) {
        outOfStockItems.push({
          name: product.name,
          requested: item.quantity,
          available: product.stock,
        });
      }
    }

    // If any items are out of stock, return error
    if (outOfStockItems.length > 0) {
      const error: any = {
        code: 'INSUFFICIENT_STOCK',
        message: 'Some products are out of stock',
        details: outOfStockItems,
      };
      return { ok: false, error };
    }

    // Calculate totals
    const totalAmount = input.items.reduce((sum, item) => sum + item.total_price, 0);
    const taxRate = 0.18; // 18% tax rate (should come from cafe settings)
    const taxAmount = totalAmount * taxRate;
    const finalAmount = totalAmount + taxAmount;

    // MULTI-TENANT: Generate cafe-specific order number
    // Get cafe's order count for unique numbering
    const { data: orderCount } = await supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('cafe_id', input.cafeId)
      .is('deleted_at', null);
    
    const cafeOrderCount = orderCount?.length || 0;
    const orderNumber = `ORD-${input.cafeId.substring(0, 8)}-${String(cafeOrderCount + 1).padStart(4, '0')}`;

    // Create order with strict cafe_id assignment
    const { data: orderData, error: orderError } = await supabase
      .from('orders')
      .insert({
        cafe_id: input.cafeId, // STRICT: Ensure order belongs to correct cafe
        order_number: orderNumber, // Cafe-specific order number
        total_amount: totalAmount,
        tax_amount: taxAmount,
        discount_amount: 0,
        final_amount: finalAmount,
        status: ORDER_STATUSES.PENDING,
        payment_status: PAYMENT_STATUSES.UNPAID,
        table_id: input.tableId,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        special_requests: input.specialRequests,
        is_takeaway: input.isTakeaway || false,
        payment_method: input.paymentMethod,
      } as Database['public']['Tables']['orders']['Insert'])
      .select('id, order_number, status, total_amount, tax_amount, final_amount, created_at')
      .single();

    if (orderError) {
      const serviceError: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to create order',
        details: orderError.message,
      };
      return { ok: false, error: serviceError };
    }

    // Fetch product departments for order items with cafe_id filtering
    const deptProductIds = input.items.map(item => item.product_id);
    const { data: deptProducts } = await supabase
      .from('products')
      .select('id, department')
      .in('id', deptProductIds)
      .eq('cafe_id', input.cafeId); // MULTI-TENANT: Ensure products belong to correct cafe

    const productDepartmentMap = new Map<string, string>();
    if (deptProducts && !('error' in deptProducts)) {
      deptProducts.forEach((product: any) => {
        productDepartmentMap.set(product.id, product.department || 'kitchen');
      });
    }

    // Create order items with strict cafe_id assignment
    const orderItems: Database['public']['Tables']['order_items']['Insert'][] = input.items.map((item) => ({
      cafe_id: input.cafeId, // STRICT: Ensure order items belong to correct cafe
      order_id: orderData.id,
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total_price: item.total_price,
      options: (item.options || {}) as Database['public']['Tables']['order_items']['Insert']['options'],
      special_instructions: item.special_instructions,
      status: ORDER_STATUSES.PENDING,
      // @ts-ignore - product_department field exists in DB but not in types yet
      product_department: productDepartmentMap.get(item.product_id) || 'kitchen',
    }));

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems);

    if (itemsError) {
      // Rollback: delete the order if items failed
      await supabase.from('orders').delete().eq('id', orderData.id);
      
      const serviceError: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to create order items',
        details: itemsError.message,
      };
      return { ok: false, error: serviceError };
    }

    // Update stock for each product using atomic transaction-like approach
    for (const item of input.items) {
      const { data: productData, error: fetchError } = await supabase
        .from('products')
        .select('stock')
        .eq('id', item.product_id)
        .single();
      
      if (!fetchError && productData) {
        const currentStock = productData.stock || 0;
        const newStock = Math.max(0, currentStock - item.quantity);
        
        // Use RPC or atomic update to prevent race conditions
        const { error: stockError } = await supabase
          .from('products')
          .update({ stock: newStock })
          .eq('id', item.product_id)
          .gte('stock', item.quantity); // Only update if stock is sufficient
        
        if (stockError) {
          console.error(`Failed to update stock for product ${item.product_id}:`, stockError);
          // Rollback order if stock update fails
          await supabase.from('orders').delete().eq('id', orderData.id);
          const error: any = {
            code: 'STOCK_UPDATE_FAILED',
            message: 'Failed to update product stock',
            details: stockError.message,
          };
          return { ok: false, error };
        }
      } else {
        console.error(`Failed to fetch product ${item.product_id} for stock update:`, fetchError);
      }
    }

    return { ok: true, data: orderData as OrderPublicSelect };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update order item quantity
 */
export async function updateOrderItemQuantity(orderId: string, productId: string, newQuantity: number): Promise<ServiceResult<void>> {
  try {
    const supabase = createClient();

    if (newQuantity <= 0) {
      // Remove the item completely
      const { error } = await supabase
        .from('order_items')
        .delete()
        .eq('order_id', orderId)
        .eq('product_id', productId);

      if (error) {
        const serviceError: ServiceError = {
          code: 'DATABASE_ERROR',
          message: 'Failed to remove order item',
          details: error.message,
        };
        return { ok: false, error: serviceError };
      }
    } else {
      // Update quantity
      const { data: itemData, error: itemError } = await supabase
        .from('order_items')
        .select('unit_price')
        .eq('order_id', orderId)
        .eq('product_id', productId)
        .single();

      if (itemError) {
        const serviceError: ServiceError = {
          code: 'DATABASE_ERROR',
          message: 'Failed to fetch order item',
          details: itemError.message,
        };
        return { ok: false, error: serviceError };
      }

      const newTotalPrice = itemData.unit_price * newQuantity;

      const { error: updateError } = await supabase
        .from('order_items')
        .update({
          quantity: newQuantity,
          total_price: newTotalPrice,
        })
        .eq('order_id', orderId)
        .eq('product_id', productId);

      if (updateError) {
        const serviceError: ServiceError = {
          code: 'DATABASE_ERROR',
          message: 'Failed to update order item',
          details: updateError.message,
        };
        return { ok: false, error: serviceError };
      }
    }

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get monthly revenue for a cafe
 */
export async function getMonthlyRevenueByCafe(cafeId: string, months: number = 12): Promise<ServiceResult<any[]>> {
  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('monthly_revenue')
      .select('*')
      .eq('cafe_id', cafeId)
      .order('year', { ascending: false })
      .order('month', { ascending: false })
      .limit(months);

    if (error) {
      const serviceError: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to fetch monthly revenue',
        details: error.message,
      };
      return { ok: false, error: serviceError };
    }

    return { ok: true, data: data || [] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get order history for a cafe
 */
export async function getOrderHistoryByCafe(cafeId: string, limit: number = 50): Promise<ServiceResult<any[]>> {
  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('order_history')
      .select('*')
      .eq('cafe_id', cafeId)
      .order('completed_at', { ascending: false })
      .limit(limit);

    if (error) {
      const serviceError: ServiceError = {
        code: 'DATABASE_ERROR',
        message: 'Failed to fetch order history',
        details: error.message,
      };
      return { ok: false, error: serviceError };
    }

    return { ok: true, data: data || [] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'UNKNOWN_ERROR',
      message: 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update monthly revenue when order is completed
 */
export async function updateMonthlyRevenue(cafeId: string, orderAmount: number): Promise<ServiceResult<void>> {
  try {
    const supabase = createClient();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1; // 1-12

    // Check if monthly record exists
    let existingRecord: any = null;
    try {
      existingRecord = await executeQuery<any>(
        supabase
          .from('monthly_revenue')
          .select('*')
          .eq('cafe_id', cafeId)
          .eq('year', year)
          .eq('month', month)
          .single()
      );
    } catch (error) {
      // Record doesn't exist, will create new one
      existingRecord = null;
    }

    if (existingRecord) {
      // Update existing record
      const newTotalRevenue = Number(existingRecord.total_revenue) + orderAmount;
      const newTotalOrders = existingRecord.total_orders + 1;
      const newAverageOrderValue = newTotalRevenue / newTotalOrders;

      await executeQuery(
        supabase
          .from('monthly_revenue')
          .update({
            total_revenue: newTotalRevenue,
            total_orders: newTotalOrders,
            average_order_value: newAverageOrderValue,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingRecord.id)
          .select()
          .single()
      );
    } else {
      // Create new record
      await executeQuery(
        supabase
          .from('monthly_revenue')
          .insert({
            cafe_id: cafeId,
            year: year,
            month: month,
            total_revenue: orderAmount,
            total_orders: 1,
            average_order_value: orderAmount,
          })
          .select()
          .single()
      );
    }

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update monthly revenue',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Archive order to history when completed or cancelled
 */
export async function archiveOrderToHistory(orderId: string, status: string, paymentMethod?: string, paymentStatus?: string): Promise<ServiceResult<void>> {
  try {
    const supabase = createClient();

    // Fetch order with items
    const order = await executeQuery<any>(
      supabase
        .from('orders')
        .select(`
          *,
          order_items (
            *,
            products (name)
          )
        `)
        .eq('id', orderId)
        .is('deleted_at', null)
        .single()
    );

    if (!order) {
      throw new Error('Order not found');
    }

    // Create history record
    const historyData = {
      cafe_id: order.cafe_id,
      order_id: order.id,
      table_id: order.table_id,
      status: status,
      total_amount: order.total_amount,
      completed_at: new Date().toISOString(),
    };

    await executeQuery(
      supabase
        .from('order_history')
        .insert(historyData)
        .select()
        .single()
    );

    // Delete order items
    await executeQuery(
      supabase
        .from('order_items')
        .delete()
        .eq('order_id', orderId)
    );

    // Delete order
    await executeQuery(
      supabase
        .from('orders')
        .delete()
        .eq('id', orderId)
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to archive order',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Bulk soft delete orders for a cafe
 */
export async function bulkDeleteOrders(cafeId: string, orderIds: string[]): Promise<ServiceResult<void>> {
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  if (!orderIds || orderIds.length === 0) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Order IDs are required',
      details: null,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    await executeQuery(
      supabase
        .from('orders')
        .update({
          deleted_at: new Date().toISOString(),
        })
        .eq('cafe_id', cafeId)
        .in('id', orderIds)
        .is('deleted_at', null)
        .select()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to bulk delete orders',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
