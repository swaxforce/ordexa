import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';

type CouponRow = Database['public']['Tables']['coupons']['Row'];

export interface CreateCouponInput {
  cafeId?: string; // support legacy key name
  branchId?: string;
  code: string;
  discountType: 'fixed' | 'percentage';
  discountAmount: number;
  maxDiscountAmount?: number;
  minOrderAmount?: number;
  maxUsages?: number;
  expiryDate?: string;
}

/**
 * Get coupons for a branch
 */
export async function getCouponsByCafe(branchId: string): Promise<ServiceResult<CouponRow[]>> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('coupons')
    .select('*')
    .eq('branch_id', branchId)
    .order('created_at', { ascending: false });

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Kuponlar getirilemedi',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data: data || [] };
}

/**
 * Create a new coupon
 */
export async function createCoupon(input: CreateCouponInput): Promise<ServiceResult<CouponRow>> {
  const supabase = createClient();
  const targetBranchId = input.branchId || input.cafeId;

  if (!targetBranchId) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Branch ID is required' } };
  }

  const { data, error } = await supabase
    .from('coupons')
    .insert({
      branch_id: targetBranchId,
      code: input.code.trim().toUpperCase(),
      discount_type: input.discountType,
      max_discount_amount: input.maxDiscountAmount || null,
      discount_amount: input.discountAmount,
      min_order_amount: input.minOrderAmount || 0,
      max_usages: input.maxUsages || 0,
      expiry_date: input.expiryDate || null,
      is_active: true
    })
    .select()
    .single();

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error.code === '23505' ? 'Bu kupon kodu zaten var' : 'Kupon oluşturulamadı',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data };
}

/**
 * Delete a coupon
 */
export async function deleteCoupon(couponId: string): Promise<ServiceResult<void>> {
  const supabase = createClient();

  const { error } = await supabase
    .from('coupons')
    .update({ is_active: false })
    .eq('id', couponId);

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Kupon silinemedi',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data: undefined };
}
