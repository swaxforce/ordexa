import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';
import { createCategorySchema, CreateCategoryInput } from '../validators/category.schema';

// Zod schema for cafeId validation - temporarily disabled for testing
const CafeIdSchema = z.string().min(1, 'Cafe ID is required');
const CategoryIdSchema = z.string().min(1, 'Category ID is required');

// Category type from database
type CategoryRow = Database['public']['Tables']['categories']['Row'];

// Selected category fields for public queries
export type CategoryPublicSelect = Pick<
  CategoryRow,
  'id' | 'name' | 'description' | 'icon' | 'color' | 'sort_order'
>;

// Selected category fields for admin queries
export type CategoryAdminSelect = Pick<
  CategoryRow,
  'id' | 'name' | 'description' | 'icon' | 'color' | 'sort_order' | 'is_active' | 'deleted_at' | 'created_at' | 'updated_at'
>;

// Update category input type
export interface UpdateCategoryInput {
  name?: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

/**
 * Get public categories for a specific cafe (only active and not deleted)
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of public categories or error
 */
export async function getPublicCategoriesByCafe(cafeId: string): Promise<ServiceResult<CategoryPublicSelect[]>> {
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

    const data = await executeQuery(
      supabase
        .from('categories')
        .select('id, name, description, icon, color, sort_order')
        .eq('cafe_id', cafeId)
        .eq('is_active', true)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
    );

    return { ok: true, data: data as CategoryPublicSelect[] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch public categories',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get all categories for a specific cafe (admin function)
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of all categories or error
 */
export async function getCategoriesByCafe(cafeId: string): Promise<ServiceResult<CategoryAdminSelect[]>> {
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

    // Check if cafe is paid
    const cafe = await executeQuery<any>(
      supabase
        .from('cafes')
        .select('is_paid')
        .eq('id', cafeId)
        .single()
    );

    if (!cafe || !cafe.is_paid) {
      const error: ServiceError = {
        code: 'PAYMENT_REQUIRED',
        message: 'Lütfen ödeme yapın',
      };
      return { ok: false, error };
    }

    const data = await executeQuery(
      supabase
        .from('categories')
        .select('id, name, description, icon, color, sort_order, is_active, deleted_at, created_at, updated_at')
        .eq('cafe_id', cafeId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
    );

    return { ok: true, data: data as CategoryAdminSelect[] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch categories',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create a new category for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @param input - Category data to create
 * @returns ServiceResult with created category or error
 */
export async function createCategoryForCafe(cafeId: string, input: unknown): Promise<ServiceResult<CategoryAdminSelect>> {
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
  const inputValidation = createCategorySchema.safeParse(input);
  
  if (!inputValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid category data',
      details: inputValidation.error.errors,
    };
    return { ok: false, error };
  }

  const validatedInput: CreateCategoryInput = inputValidation.data;

  try {
    const supabase = createClient();

    const data = await executeQuery<CategoryAdminSelect | null>(
      supabase
        .from('categories')
        .insert({
          cafe_id: cafeId,
          name: validatedInput.name,
          description: validatedInput.description,
          icon: validatedInput.icon,
          color: validatedInput.color,
          sort_order: validatedInput.sort_order,
          is_active: validatedInput.is_active,
        } as Database['public']['Tables']['categories']['Insert'])
        .select('id, name, description, icon, color, sort_order, is_active, deleted_at, created_at, updated_at')
        .single() as any
    );

    if (!data) {
      throw new Error('Category creation failed');
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to create category',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update an existing category for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @param categoryId - The UUID of the category to update
 * @param input - Category data to update
 * @returns ServiceResult with updated category or error
 */
export async function updateCategoryForCafe(cafeId: string, categoryId: string, input: UpdateCategoryInput): Promise<ServiceResult<CategoryAdminSelect>> {
  // Validate cafeId
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  // Validate categoryId
  const categoryIdValidation = CategoryIdSchema.safeParse(categoryId);
  
  if (!categoryIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid category ID format',
      details: categoryIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<CategoryAdminSelect | null>(
      supabase
        .from('categories')
        .update(input as Database['public']['Tables']['categories']['Update'])
        .eq('cafe_id', cafeId)
        .eq('id', categoryId)
        .select('id, name, description, icon, color, sort_order, is_active, deleted_at, created_at, updated_at')
        .single() as any
    );

    if (!data) {
      throw new Error('Category update failed');
    }

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update category',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Soft delete a category for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @param categoryId - The UUID of the category to soft delete
 * @returns ServiceResult with success or error
 */
export async function softDeleteCategoryForCafe(cafeId: string, categoryId: string): Promise<ServiceResult<void>> {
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

  // Validate categoryId with Zod
  const categoryIdValidation = CategoryIdSchema.safeParse(categoryId);
  
  if (!categoryIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid category ID format',
      details: categoryIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    await executeQuery(
      supabase
        .from('categories')
        .update({
          deleted_at: new Date().toISOString(),
        } as Database['public']['Tables']['categories']['Update'])
        .eq('cafe_id', cafeId)
        .eq('id', categoryId)
        .is('deleted_at', null)
        .select()
        .single()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to soft delete category',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create multiple categories for a cafe
 */
export async function createCategoriesBulkForCafe(cafeId: string, categories: string[]): Promise<ServiceResult<CategoryAdminSelect[]>> {
  try {
    const supabase = createClient();
    
    const createdCategories: CategoryAdminSelect[] = [];
    
    for (const categoryName of categories) {
      const result = await createCategoryForCafe(cafeId, {
        name: categoryName,
        color: null,
        icon: null,
        sort_order: 0,
      });
      
      if (result.ok) {
        createdCategories.push(result.data);
      }
    }
    
    return { ok: true, data: createdCategories };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'An unexpected error occurred',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Bulk delete categories for a cafe
 */
export async function bulkDeleteCategories(cafeId: string, categoryIds: string[]): Promise<ServiceResult<void>> {
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  if (!categoryIds || categoryIds.length === 0) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Category IDs are required',
      details: null,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    await executeQuery(
      supabase
        .from('categories')
        .update({
          deleted_at: new Date().toISOString(),
        } as Database['public']['Tables']['categories']['Update'])
        .eq('cafe_id', cafeId)
        .in('id', categoryIds)
        .is('deleted_at', null)
        .select()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to bulk delete categories',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
