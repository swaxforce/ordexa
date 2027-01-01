import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';
import { createTableSchema, CreateTableInput, UpdateTableInput } from '../validators/table.schema';

// Zod validation schemas
const BranchIdSchema = z.string().uuid('Invalid branch ID format');
const TableIdSchema = z.string().uuid('Invalid table ID format');

// Table type from database
type TableRow = Database['public']['Tables']['tables']['Row'];

// Selected table fields for admin queries
export type TableAdminSelect = Pick<
  TableRow,
  'id' | 'table_number' | 'name' | 'capacity' | 'is_active' | 'location' | 'archived_at' | 'created_at' | 'updated_at' | 'public_token' | 'qr_token' | 'branch_id' | 'organization_id'
>;

/**
 * Get all tables for a specific branch (admin view)
 */
export async function getTablesByCafe(branchId: string): Promise<ServiceResult<TableAdminSelect[]>> {
  const validationResult = BranchIdSchema.safeParse(branchId);
  if (!validationResult.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid branch ID format', details: validationResult.error.errors }
    };
  }

  try {
    const supabase = createClient();
    const data = await executeQuery<TableAdminSelect[]>(
      supabase
        .from('tables')
        .select('id, table_number, name, capacity, is_active, location, archived_at, created_at, updated_at, public_token, qr_token, branch_id, organization_id')
        .eq('branch_id', branchId)
        .is('archived_at', null)
        .order('table_number', { ascending: true })
    );

    return { ok: true, data: data || [] };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch tables' }
    };
  }
}

/**
 * Create a new table
 */
export async function createTableForCafe(branchId: string, input: unknown): Promise<ServiceResult<TableAdminSelect>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  if (!branchIdValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid branch ID format', details: branchIdValidation.error.errors }
    };
  }

  const inputValidation = createTableSchema.safeParse(input);
  if (!inputValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid table data', details: inputValidation.error.errors }
    };
  }

  const validatedInput: CreateTableInput = inputValidation.data;

  try {
    const supabase = createClient();

    // Get branch's organization_id
    const branch = await executeQuery<{ organization_id: string }>(
      supabase.from('branches').select('organization_id').eq('id', branchId).single()
    );

    const data = await executeQuery<TableAdminSelect>(
      supabase
        .from('tables')
        .insert({
          branch_id: branchId,
          organization_id: branch.organization_id,
          table_number: validatedInput.table_number,
          name: validatedInput.name,
          capacity: validatedInput.capacity || 4,
          is_active: validatedInput.is_active ?? true,
          location: validatedInput.location || 'indoor',
          public_token: crypto.randomUUID()
        })
        .select('id, table_number, name, capacity, is_active, location, archived_at, created_at, updated_at, public_token, qr_token, branch_id, organization_id')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return {
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Bu masa numarası zaten var' }
      };
    }
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to create table' }
    };
  }
}

/**
 * Update a table
 */
export async function updateTableForCafe(branchId: string, tableId: string, input: unknown): Promise<ServiceResult<TableAdminSelect>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  const tableIdValidation = TableIdSchema.safeParse(tableId);
  
  if (!branchIdValidation.success || !tableIdValidation.success) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid identifiers' } };
  }

  const inputValidation = z.object({
    table_number: z.string().min(1).max(20).trim().optional(),
    name: z.string().max(255).optional(),
    capacity: z.number().int().min(1).optional(),
    is_active: z.boolean().optional(),
    is_occupied: z.boolean().optional(),
    location: z.string().max(50).optional(),
  }).safeParse(input);
  
  if (!inputValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid table data', details: inputValidation.error.errors }
    };
  }

  try {
    const supabase = createClient();
    const data = await executeQuery<TableAdminSelect>(
      supabase
        .from('tables')
        .update(inputValidation.data)
        .eq('branch_id', branchId)
        .eq('id', tableId)
        .select('id, table_number, name, capacity, is_active, location, archived_at, created_at, updated_at, public_token, qr_token, branch_id, organization_id')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to update table' }
    };
  }
}

/**
 * Soft delete a table
 */
export async function softDeleteTableForCafe(branchId: string, tableId: string): Promise<ServiceResult<void>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  const tableIdValidation = TableIdSchema.safeParse(tableId);
  
  if (!branchIdValidation.success || !tableIdValidation.success) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid identifiers' } };
  }

  try {
    const supabase = createClient();
    await executeQuery(
      supabase
        .from('tables')
        .update({
          archived_at: new Date().toISOString(),
          is_active: false
        })
        .eq('branch_id', branchId)
        .eq('id', tableId)
        .select('id')
        .single()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to archive table' }
    };
  }
}

/**
 * Bulk delete tables
 */
export async function bulkDeleteTables(branchId: string, tableIds: string[]): Promise<ServiceResult<void>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  if (!branchIdValidation.success) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid branch ID format' } };
  }

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('tables')
      .update({
        archived_at: new Date().toISOString(),
        is_active: false
      })
      .eq('branch_id', branchId)
      .in('id', tableIds);

    if (error) throw error;

    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to bulk delete tables' }
    };
  }
}

/**
 * Refresh QR token for a table
 */
export async function refreshTableToken(branchId: string, tableId: string): Promise<ServiceResult<string>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  const tableIdValidation = TableIdSchema.safeParse(tableId);

  if (!branchIdValidation.success || !tableIdValidation.success) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid identifiers' } };
  }

  try {
    const supabase = createClient();
    const newToken = crypto.randomUUID();

    const data = await executeQuery<{ public_token: string }>(
      supabase
        .from('tables')
        .update({ public_token: newToken })
        .eq('branch_id', branchId)
        .eq('id', tableId)
        .select('public_token')
        .single()
    );

    return { ok: true, data: data.public_token };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to refresh token' }
    };
  }
}
