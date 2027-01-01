import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';
import { createCategorySchema, CreateCategoryInput, UpdateCategoryInput } from '../validators/category.schema';

// Zod schemas for validation
const BranchIdSchema = z.string().uuid('Invalid branch ID format');
const CategoryIdSchema = z.string().uuid('Invalid category ID format');

// Category type from database
type CategoryRow = Database['public']['Tables']['categories']['Row'];

// Selected fields for admin views
export type CategoryAdminSelect = Pick<
  CategoryRow,
  'id' | 'name' | 'description' | 'sort_order' | 'created_at' | 'updated_at'
>;

/**
 * Get all categories for a branch (admin views)
 */
export async function getCategoriesByCafe(branchId: string): Promise<ServiceResult<CategoryAdminSelect[]>> {
  const validationResult = BranchIdSchema.safeParse(branchId);
  
  if (!validationResult.success) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid branch ID format',
        details: validationResult.error.errors,
      }
    };
  }

  try {
    const supabase = createClient();

    // Verify if branch is active/paid
    const branch = await executeQuery<{ is_paid: boolean }>(
      supabase
        .from('branches')
        .select('is_paid')
        .eq('id', branchId)
        .single()
    );

    if (!branch.is_paid) {
      return {
        ok: false,
        error: {
          code: 'PAYMENT_REQUIRED',
          message: 'Lütfen ödeme yapın',
        }
      };
    }

    const data = await executeQuery<CategoryAdminSelect[]>(
      supabase
        .from('categories')
        .select('id, name, description, sort_order, created_at, updated_at')
        .eq('branch_id', branchId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
    );

    return { ok: true, data: data || [] };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'DATABASE_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch categories',
      }
    };
  }
}

/**
 * Create new category
 */
export async function createCategoryForCafe(branchId: string, input: unknown): Promise<ServiceResult<CategoryAdminSelect>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  if (!branchIdValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid branch ID format', details: branchIdValidation.error.errors }
    };
  }

  const inputValidation = createCategorySchema.safeParse(input);
  if (!inputValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid category data', details: inputValidation.error.errors }
    };
  }

  const validatedInput: CreateCategoryInput = inputValidation.data;

  try {
    const supabase = createClient();

    const data = await executeQuery<CategoryAdminSelect>(
      supabase
        .from('categories')
        .insert({
          branch_id: branchId,
          name: validatedInput.name,
          description: validatedInput.description,
          sort_order: validatedInput.sort_order || 0
        })
        .select('id, name, description, sort_order, created_at, updated_at')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to create category' }
    };
  }
}

/**
 * Update category
 */
export async function updateCategoryForCafe(branchId: string, categoryId: string, input: unknown): Promise<ServiceResult<CategoryAdminSelect>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  const categoryIdValidation = CategoryIdSchema.safeParse(categoryId);
  
  if (!branchIdValidation.success || !categoryIdValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid identifiers' }
    };
  }

  const inputValidation = z.object({
    name: z.string().min(1).max(50).trim().optional(),
    description: z.string().max(255).optional(),
    sort_order: z.number().int().optional(),
  }).safeParse(input);

  if (!inputValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid category data', details: inputValidation.error.errors }
    };
  }

  const validatedInput = inputValidation.data;

  try {
    const supabase = createClient();

    const data = await executeQuery<CategoryAdminSelect>(
      supabase
        .from('categories')
        .update(validatedInput)
        .eq('branch_id', branchId)
        .eq('id', categoryId)
        .select('id, name, description, sort_order, created_at, updated_at')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to update category' }
    };
  }
}

/**
 * Delete a category
 */
export async function softDeleteCategoryForCafe(branchId: string, categoryId: string): Promise<ServiceResult<void>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  const categoryIdValidation = CategoryIdSchema.safeParse(categoryId);
  
  if (!branchIdValidation.success || !categoryIdValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid identifiers' }
    };
  }

  try {
    const supabase = createClient();

    // Delete category
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('branch_id', branchId)
      .eq('id', categoryId);

    if (error) throw error;
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to delete category' }
    };
  }
}

export type { UpdateCategoryInput } from '../validators/category.schema';

/**
 * Bulk delete categories
 */
export async function bulkDeleteCategories(branchId: string, categoryIds: string[]): Promise<ServiceResult<void>> {
  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('branch_id', branchId)
      .in('id', categoryIds);

    if (error) throw error;
    return { ok: true, data: undefined };
  } catch (error: any) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error.message }
    };
  }
}
