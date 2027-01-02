import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';

// Zod validation schemas
const BranchIdSchema = z.string().min(1, 'Branch ID is required');
const CategoryIdSchema = z.string().min(1, 'Category ID is required');
const ProductIdSchema = z.string().min(1, 'Product ID is required');

// Product type from database
type ProductRow = Database['public']['Tables']['products']['Row'];

// Product admin select type
export type ProductAdminSelect = Pick<
  ProductRow,
  'id' | 'name' | 'description' | 'price' | 'image_url' | 'category_id' | 'is_available' | 'is_featured' | 'sort_order' | 'created_at' | 'updated_at' | 'icon' | 'stock' | 'department' | 'stock_quantity' | 'min_stock_threshold'
>;

// Create product input type
export interface CreateProductInput {
  cafeId?: string; // support legacy key name
  branchId?: string;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
  category_id?: string | null;
  is_available?: boolean;
  is_featured?: boolean;
  sort_order?: number;
  stock?: number | null;
  icon?: string;
  department?: string | null;
  stock_quantity?: number;
  min_stock_threshold?: number;
}

export interface UpdateProductInput {
  name?: string;
  description?: string | null;
  price?: number;
  image_url?: string | null;
  category_id?: string | null;
  is_available?: boolean;
  is_featured?: boolean;
  sort_order?: number;
  stock?: number | null;
  icon?: string;
  department?: string | null;
  stock_quantity?: number;
  min_stock_threshold?: number;
}

/**
 * Get all products for a specific branch (admin view)
 */
export async function getProductsByCafe(branchId: string): Promise<ServiceResult<ProductAdminSelect[]>> {
  const validationResult = BranchIdSchema.safeParse(branchId);
  if (!validationResult.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid branch ID format', details: validationResult.error.errors }
    };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<ProductAdminSelect[]>(
      supabase
        .from('products')
        .select('id, name, description, price, image_url, category_id, is_available, is_featured, sort_order, created_at, updated_at, icon, stock, department, stock_quantity, min_stock_threshold')
        .eq('branch_id', branchId)
        .order('sort_order', { ascending: true })
    );

    // Predict fallback icons for products without icons
    const productsWithIcons = data.map(product => {
      if (!product.icon || product.icon.trim() === '') {
        return { ...product, icon: predictIconFallback(product.name) };
      }
      return product;
    });

    return { ok: true, data: productsWithIcons };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch products' }
    };
  }
}

/**
 * Create a new product
 */
export async function createProduct(input: CreateProductInput): Promise<ServiceResult<ProductAdminSelect>> {
  const targetBranchId = input.branchId || input.cafeId;
  const branchIdValidation = BranchIdSchema.safeParse(targetBranchId);
  
  if (!branchIdValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid branch ID format', details: branchIdValidation.error.errors }
    };
  }

  if (!targetBranchId) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Branch ID is required' }
    };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<ProductAdminSelect>(
      supabase
        .from('products')
        .insert({
          branch_id: targetBranchId,
          name: input.name,
          description: input.description,
          price: input.price,
          image_url: input.image_url,
          category_id: input.category_id,
          is_available: input.is_available ?? true,
          is_featured: input.is_featured ?? false,
          sort_order: input.sort_order ?? 0,
          stock: input.stock ?? null,
          icon: input.icon || '🍽️',
          department: input.department || 'kitchen',
          stock_quantity: input.stock_quantity || 0,
          min_stock_threshold: input.min_stock_threshold || 0
        })
        .select('id, name, description, price, image_url, category_id, is_available, is_featured, sort_order, created_at, updated_at, icon, stock, department, stock_quantity, min_stock_threshold')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to create product' }
    };
  }
}

/**
 * Update product
 */
export async function updateProduct(branchId: string, productId: string, input: UpdateProductInput): Promise<ServiceResult<ProductAdminSelect>> {
  const productIdValidation = ProductIdSchema.safeParse(productId);
  
  if (!productIdValidation.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid product ID format', details: productIdValidation.error.errors }
    };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<ProductAdminSelect>(
      supabase
        .from('products')
        .update(input)
        .eq('branch_id', branchId)
        .eq('id', productId)
        .select('id, name, description, price, image_url, category_id, is_available, is_featured, sort_order, created_at, updated_at, icon, stock, department, stock_quantity, min_stock_threshold')
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to update product' }
    };
  }
}

/**
 * Delete product
 */
export async function deleteProduct(branchId: string, productId: string): Promise<ServiceResult<void>> {
  const branchIdValidation = BranchIdSchema.safeParse(branchId);
  const productIdValidation = ProductIdSchema.safeParse(productId);
  
  if (!branchIdValidation.success || !productIdValidation.success) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid identifiers' } };
  }

  try {
    const supabase = createClient();

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('branch_id', branchId)
      .eq('id', productId);

    if (error) throw error;

    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error instanceof Error ? error.message : 'Failed to delete product' }
    };
  }
}

// Fallback icon prediction helper
function predictIconFallback(productName: string): string {
  const lowerName = productName.toLowerCase();
  
  if (lowerName.includes('burger') || lowerName.includes('hamburger') || lowerName.includes('sandviç') || lowerName.includes('tost')) {
    return '🍔';
  }
  if (lowerName.includes('pizza')) {
    return '🍕';
  }
  if (lowerName.includes('tatlı') || lowerName.includes('pasta') || lowerName.includes('kek') || lowerName.includes('dondurma')) {
    return '🍰';
  }
  if (lowerName.includes('kahve') || lowerName.includes('çay') || lowerName.includes('latte') || lowerName.includes('espresso') || lowerName.includes('cappuccino')) {
    return '☕';
  }
  if (lowerName.includes('kola') || lowerName.includes('soda') || lowerName.includes('gazoz') || lowerName.includes('meyve suyu') || lowerName.includes('fanta') || lowerName.includes('sprite')) {
    return '🥤';
  }
  if (lowerName.includes('bira') || lowerName.includes('şarap') || lowerName.includes('viski') || lowerName.includes('rakı') || lowerName.includes('alkol') || lowerName.includes('kokteyl')) {
    return '🍺';
  }
  if (lowerName.includes('salata')) {
    return '🥗';
  }
  if (lowerName.includes('çorba')) {
    return '🥣';
  }
  if (lowerName.includes('makarna') || lowerName.includes('spagetti')) {
    return '🍝';
  }
  if (lowerName.includes('et') || lowerName.includes('tavuk') || lowerName.includes('köfte') || lowerName.includes('kebap') || lowerName.includes('steak')) {
    return '🥩';
  }
  
  return '🍽️';
}

/**
 * Bulk delete products
 */
export async function bulkDeleteProducts(branchId: string, productIds: string[]): Promise<ServiceResult<void>> {
  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('branch_id', branchId)
      .in('id', productIds);

    if (error) throw error;
    return { ok: true, data: undefined };
  } catch (error: any) {
    return {
      ok: false,
      error: { code: 'DATABASE_ERROR', message: error.message }
    };
  }
}
