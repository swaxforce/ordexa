import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';

// Zod schema for cafeId validation
const CafeIdSchema = z.string().uuid('Invalid branch ID format');

// Cafe type from database (linked to branches table)
type BranchRow = Database['public']['Tables']['branches']['Row'];

// Selected fields for public queries
export type CafePublicSelect = Pick<
  BranchRow,
  'id' | 'name' | 'slug' | 'description' | 'address' | 'phone' | 'email' | 'logo_url' | 'cover_image_url' | 'currency' | 'tax_rate' | 'show_tax' | 'is_active' | 'settings'
>;

/**
 * Update branch by ID
 */
export async function updateCafe(cafeId: string, updates: {
  name?: string;
  description?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logo_url?: string | null;
  cover_image_url?: string | null;
  currency?: string;
  tax_rate?: number;
  show_tax?: boolean;
  is_active?: boolean;
  settings?: any;
}): Promise<ServiceResult<CafePublicSelect>> {
  const validationResult = CafeIdSchema.safeParse(cafeId);
  
  if (!validationResult.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid branch ID format',
      details: validationResult.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<CafePublicSelect>(
      supabase
        .from('branches')
        .update(updates)
        .eq('id', cafeId)
        .select('id, name, slug, description, address, phone, email, logo_url, cover_image_url, currency, tax_rate, show_tax, is_active, settings')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update branch',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
