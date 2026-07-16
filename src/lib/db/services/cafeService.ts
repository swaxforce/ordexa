import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';

// Zod schema for cafeId validation
const CafeIdSchema = z.string().uuid('Invalid cafe ID format');

// Cafe type from database
type CafeRow = Database['public']['Tables']['cafes']['Row'];

// Selected cafe fields for public queries
export type CafePublicSelect = Pick<
  CafeRow,
  'id' | 'name' | 'slug' | 'description' | 'address' | 'phone' | 'email' | 'logo_url' | 'cover_image_url' | 'currency' | 'tax_rate' | 'show_tax' | 'is_active' | 'settings'
>;

// Selected cafe fields for admin queries
export type CafeAdminSelect = Pick<
  CafeRow,
  'id' | 'name' | 'slug' | 'description' | 'address' | 'phone' | 'email' | 'logo_url' | 'cover_image_url' | 'currency' | 'tax_rate' | 'show_tax' | 'is_active' | 'is_paid' | 'created_at' | 'updated_at'
>;

/**
 * Get cafe by slug (for dynamic routing)
 * @param slug - The slug of the cafe
 * @returns ServiceResult with cafe or error
 */
export async function getCafeBySlug(slug: string): Promise<ServiceResult<CafePublicSelect>> {
  if (!slug || slug.trim() === '') {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Cafe slug is required',
      details: null,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<CafePublicSelect | null>(
      supabase
        .from('cafes')
        .select('id, name, slug, description, address, phone, email, logo_url, cover_image_url, currency, tax_rate, show_tax, is_active, settings')
        .eq('slug', slug)
        .is('deleted_at', null)
        .single() as any
    );

    if (!data) {
      throw new Error('Cafe not found');
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch cafe',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get cafe by ID
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with cafe or error
 */
export async function getCafeById(cafeId: string): Promise<ServiceResult<CafePublicSelect>> {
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

    const data = await executeQuery<CafePublicSelect | null>(
      supabase
        .from('cafes')
        .select('id, name, slug, description, address, phone, email, logo_url, cover_image_url, currency, tax_rate, show_tax, is_active, settings')
        .eq('id', cafeId)
        .is('deleted_at', null)
        .single() as any
    );

    if (!data) {
      throw new Error('Cafe not found');
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch cafe',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get cafe by ID or slug (smart detection)
 * @param identifier - Either a UUID or a slug string
 * @returns ServiceResult with cafe or error
 */
export async function getCafeByIdOrSlug(identifier: string): Promise<ServiceResult<CafePublicSelect>> {
  if (!identifier || identifier.trim() === '') {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Cafe identifier is required',
      details: null,
    };
    return { ok: false, error };
  }

  // Check if identifier is a UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const isUUID = uuidRegex.test(identifier);

  try {
    const supabase = createClient();

    let data: CafePublicSelect | null = null;

    if (isUUID) {
      console.log('Querying cafe by UUID:', identifier);
      data = await executeQuery<CafePublicSelect | null>(
        supabase
          .from('cafes')
          .select('id, name, slug, description, address, phone, email, logo_url, cover_image_url, currency, tax_rate, show_tax, is_active, settings')
          .eq('id', identifier)
          .is('deleted_at', null)
          .single() as any
      );
    } else {
      console.log('Querying cafe by slug:', identifier);
      data = await executeQuery<CafePublicSelect | null>(
        supabase
          .from('cafes')
          .select('id, name, slug, description, address, phone, email, logo_url, cover_image_url, currency, tax_rate, show_tax, is_active, settings')
          .eq('slug', identifier)
          .is('deleted_at', null)
          .single() as any
      );
    }

    if (!data) {
      throw new Error('Cafe not found');
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: isUUID ? 'Cafe not found by ID' : 'Cafe not found by slug',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update cafe by ID
 * @param cafeId - The UUID of the cafe
 * @param updates - The fields to update
 * @returns ServiceResult with updated cafe or error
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
    console.error('Invalid cafe ID format for update:', cafeId, validationResult.error.errors);
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: validationResult.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    console.log('Updating cafe with ID:', cafeId, 'Updates:', updates);

    const data = await executeQuery<CafePublicSelect | null>(
      supabase
        .from('cafes')
        .update(updates)
        .eq('id', cafeId)
        .select('id, name, slug, description, address, phone, email, logo_url, cover_image_url, currency, tax_rate, show_tax, is_active, settings')
        .single() as any
    );

    if (!data) {
      throw new Error('Cafe update returned null');
    }

    console.log('Cafe updated successfully:', data);
    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update cafe',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get table by cafe slug and table number
 * @param cafeSlug - The slug of the cafe
 * @param tableNumber - The table number
 * @returns ServiceResult with table or error
 */
export async function getTableByCafeSlugAndTableNumber(cafeSlug: string, tableNumber: string): Promise<ServiceResult<{ id: string; table_number: string; name: string | null; capacity: number | null; location: string | null; cafe_id: string }>> {
  if (!cafeSlug || cafeSlug.trim() === '') {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Cafe slug is required',
      details: null,
    };
    return { ok: false, error };
  }

  if (!tableNumber || tableNumber.trim() === '') {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Table number is required',
      details: null,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const cafeData = await executeQuery<any>(
      supabase
        .from('cafes')
        .select('id')
        .eq('slug', cafeSlug)
        .is('deleted_at', null)
        .single()
    );

    if (!cafeData) {
      throw new Error('Cafe not found');
    }

    const cafeId = cafeData.id;

    const tableData = await executeQuery<any>(
      supabase
        .from('tables')
        .select('id, table_number, name, capacity, location, cafe_id')
        .eq('cafe_id', cafeId)
        .eq('table_number', tableNumber)
        .eq('is_active', true)
        .is('deleted_at', null)
        .single()
    );

    if (!tableData) {
      throw new Error('Table not found');
    }

    return { ok: true, data: tableData };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch table',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
