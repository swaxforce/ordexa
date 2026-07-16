import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';
import { createTableSchema, CreateTableInput, UpdateTableInput } from '../validators/table.schema';

// Zod schema for cafeId validation
const CafeIdSchema = z.string().uuid('Invalid cafe ID format');
const TableIdSchema = z.string().uuid('Invalid table ID format');

// Table type from database
type TableRow = Database['public']['Tables']['tables']['Row'];

// Selected table fields for public queries
export type TablePublicSelect = Pick<
  TableRow,
  'id' | 'table_number' | 'name' | 'capacity' | 'location'
>;

// Selected table fields for admin queries
export type TableAdminSelect = Pick<
  TableRow,
  'id' | 'table_number' | 'name' | 'qr_code' | 'capacity' | 'is_active' | 'location' | 'deleted_at' | 'created_at' | 'updated_at'
>;

/**
 * Get public tables for a specific cafe (only active and not deleted)
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of public tables or error
 */
export async function getPublicTablesByCafe(cafeId: string): Promise<ServiceResult<TablePublicSelect[]>> {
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

    const data = await executeQuery<TablePublicSelect[]>(
      supabase
        .from('tables')
        .select('id, table_number, name, capacity, location')
        .eq('cafe_id', cafeId)
        .eq('is_active', true)
        .is('deleted_at', null)
        .order('table_number', { ascending: true })
        .order('created_at', { ascending: false }) as any
    );

    return { ok: true, data: data || [] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch public tables',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get all tables for a specific cafe (admin function)
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of all tables or error
 */
export async function getTablesByCafe(cafeId: string): Promise<ServiceResult<TableAdminSelect[]>> {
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

    const data = await executeQuery<TableAdminSelect[]>(
      supabase
        .from('tables')
        .select('id, table_number, name, qr_code, capacity, is_active, location, deleted_at, created_at, updated_at')
        .eq('cafe_id', cafeId)
        .order('table_number', { ascending: true })
        .order('created_at', { ascending: false }) as any
    );

    return { ok: true, data: data || [] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch tables',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get a public table by ID for a specific cafe (for QR flow)
 * @param cafeId - The UUID of the cafe
 * @param tableId - The UUID of the table
 * @returns ServiceResult with table or error
 */
export async function getPublicTableByIdForCafe(cafeId: string, tableId: string): Promise<ServiceResult<TablePublicSelect>> {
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

    const data = await executeQuery<TablePublicSelect | null>(
      supabase
        .from('tables')
        .select('id, table_number, name, capacity, location')
        .eq('cafe_id', cafeId)
        .eq('id', tableId)
        .eq('is_active', true)
        .is('deleted_at', null)
        .single() as any
    );

    if (!data) {
      throw new Error('Table not found');
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch table',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create a new table for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @param input - Table data to create
 * @returns ServiceResult with created table or error
 */
export async function createTableForCafe(cafeId: string, input: unknown): Promise<ServiceResult<TableAdminSelect>> {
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

  // Validate input with Zod schema
  const inputValidation = createTableSchema.safeParse(input);
  
  if (!inputValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid table data',
      details: inputValidation.error.errors,
    };
    return { ok: false, error };
  }

  const validatedInput: CreateTableInput = inputValidation.data;

  try {
    const supabase = createClient();

    const data = await executeQuery<TableAdminSelect | null>(
      supabase
        .from('tables')
        .insert({
          cafe_id: cafeId,
          table_number: validatedInput.table_number,
          name: validatedInput.name,
          qr_code: validatedInput.qr_code,
          capacity: validatedInput.capacity,
          is_active: validatedInput.is_active,
          location: validatedInput.location,
        } as Database['public']['Tables']['tables']['Insert'])
        .select('id, table_number, name, qr_code, capacity, is_active, location, deleted_at, created_at, updated_at')
        .single() as any
    );

    if (!data) {
      throw new Error('Table creation returned null');
    }

    return { ok: true, data };
  } catch (error) {
    // Handle unique constraint violation
    if (error instanceof Error && (error as any).code === '23505') {
      const serviceError: ServiceError = {
        code: 'VALIDATION_ERROR',
        message: 'Table number already exists for this cafe',
        details: error.message,
      };
      return { ok: false, error: serviceError };
    }

    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to create table',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update a table for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @param tableId - The UUID of the table to update
 * @param input - Table data to update
 * @returns ServiceResult with updated table or error
 */
export async function updateTableForCafe(cafeId: string, tableId: string, input: unknown): Promise<ServiceResult<TableAdminSelect>> {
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

  // Validate input with Zod schema
  const inputValidation = z.object({
    table_number: z.string().min(1).max(20).trim().optional(),
    name: z.string().max(255).optional(),
    qr_code: z.string().optional(),
    capacity: z.number().int().min(1).optional(),
    is_active: z.boolean().optional(),
    location: z.string().max(50).optional(),
    is_occupied: z.boolean().optional(),
  }).safeParse(input);
  
  if (!inputValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid table data',
      details: inputValidation.error.errors,
    };
    return { ok: false, error };
  }

  const validatedInput: UpdateTableInput = inputValidation.data;

  try {
    const supabase = createClient();

    const data = await executeQuery<TableAdminSelect | null>(
      supabase
        .from('tables')
        .update(validatedInput as Database['public']['Tables']['tables']['Update'])
        .eq('cafe_id', cafeId)
        .eq('id', tableId)
        .is('deleted_at', null)
        .select('id, table_number, name, qr_code, capacity, is_active, location, deleted_at, created_at, updated_at')
        .single() as any
    );

    if (!data) {
      throw new Error('Table update returned null');
    }

    return { ok: true, data };
  } catch (error) {
    // Handle unique constraint violation
    if (error instanceof Error && (error as any).code === '23505') {
      const serviceError: ServiceError = {
        code: 'VALIDATION_ERROR',
        message: 'Table number already exists for this cafe',
        details: error.message,
      };
      return { ok: false, error: serviceError };
    }

    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update table',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Soft delete a table for a specific cafe
 * Sets deleted_at and is_active = false
 * @param cafeId - The UUID of the cafe
 * @param tableId - The UUID of the table to soft delete
 * @returns ServiceResult with success or error
 */
export async function softDeleteTableForCafe(cafeId: string, tableId: string): Promise<ServiceResult<void>> {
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

    await executeQuery(
      supabase
        .from('tables')
        .update({
          deleted_at: new Date().toISOString(),
          is_active: false,
        } as Database['public']['Tables']['tables']['Update'])
        .eq('cafe_id', cafeId)
        .eq('id', tableId)
        .is('deleted_at', null)
        .select()
        .single()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to soft delete table',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Bulk soft delete tables for a cafe
 */
export async function bulkDeleteTables(cafeId: string, tableIds: string[]): Promise<ServiceResult<void>> {
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  if (!tableIds || tableIds.length === 0) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Table IDs are required',
      details: null,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    await executeQuery(
      supabase
        .from('tables')
        .update({
          deleted_at: new Date().toISOString(),
          is_active: false,
        } as Database['public']['Tables']['tables']['Update'])
        .eq('cafe_id', cafeId)
        .in('id', tableIds)
        .is('deleted_at', null)
        .select()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to bulk delete tables',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
