import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';

type ReviewRow = Database['public']['Tables']['reviews']['Row'];

/**
 * Get reviews for a branch
 */
export async function getReviewsByCafe(branchId: string): Promise<ServiceResult<ReviewRow[]>> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('branch_id', branchId)
    .order('created_at', { ascending: false });

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Değerlendirmeler getirilemedi',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data: data || [] };
}

/**
 * Get average rating for a branch
 */
export async function getAverageRating(branchId: string): Promise<ServiceResult<{ average: number; count: number }>> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('reviews')
    .select('rating')
    .eq('branch_id', branchId);

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Ortalama puan hesaplanamadı',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  if (!data || data.length === 0) {
    return { ok: true, data: { average: 0, count: 0 } };
  }

  const total = data.reduce((sum, review) => sum + review.rating, 0);
  const average = total / data.length;

  return { ok: true, data: { average, count: data.length } };
}
