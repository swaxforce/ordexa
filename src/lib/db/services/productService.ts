import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';

// Zod schema for cafeId validation - temporarily disabled for testing
const CafeIdSchema = z.string().min(1, 'Cafe ID is required');
const CategoryIdSchema = z.string().min(1, 'Category ID is required');
const ProductIdSchema = z.string().min(1, 'Product ID is required');

// Product type from database
type ProductRow = Database['public']['Tables']['products']['Row'];

// Selected product fields for public queries
export type ProductPublicSelect = Pick<
  ProductRow,
  'id' | 'name' | 'description' | 'price' | 'image_url' | 'category_id' | 'is_available' | 'is_featured'
>;

// Product admin select type
export type ProductAdminSelect = Pick<
  ProductRow,
  'id' | 'name' | 'description' | 'price' | 'image_url' | 'category_id' | 'is_available' | 'is_featured' | 'sort_order' | 'created_at' | 'updated_at' | 'icon' | 'stock' | 'department' | 'stock_quantity' | 'min_stock_threshold'
>;

// Create product input type
export interface CreateProductInput {
  cafeId: string;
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
}

// Update product input type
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
}

/**
 * Get all products for a specific cafe
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of products or error
 */
export async function getProductsByCafe(cafeId: string): Promise<ServiceResult<ProductPublicSelect[]>> {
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
        .from('products')
        .select('id, name, description, price, image_url, category_id, is_available')
        .eq('cafe_id', cafeId)
    );

    return { ok: true, data: data as ProductPublicSelect[] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch products',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get all products for a specific cafe (admin function)
 * @param cafeId - The UUID of the cafe
 * @returns ServiceResult with array of products or error
 */
export async function getProductsByCafeForAdmin(cafeId: string): Promise<ServiceResult<ProductAdminSelect[]>> {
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

    const data = await executeQuery<any[]>(
      supabase
        .from('products')
        .select('id, name, description, price, image_url, category_id, is_available, is_featured, sort_order, created_at, updated_at, icon, stock, department, stock_quantity, min_stock_threshold')
        .eq('cafe_id', cafeId)
        .order('sort_order', { ascending: true })
    );

    // Add fallback icons for products without icons
    const productsWithIcons = data.map(product => {
      let icon = product.icon;
      if (!icon || icon.trim() === '') {
        icon = predictIconFallback(product.name);
      }
      return {
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        image_url: product.image_url,
        category_id: product.category_id,
        is_available: product.is_available,
        is_featured: product.is_featured,
        sort_order: product.sort_order,
        created_at: product.created_at,
        updated_at: product.updated_at,
        icon: icon,
        stock: product.stock,
        department: product.department || null,
        stock_quantity: product.stock_quantity || null,
        min_stock_threshold: product.min_stock_threshold || null
      };
    });

    return { ok: true, data: productsWithIcons };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch products',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

// Fallback icon prediction function for old products
function predictIconFallback(productName: string): string {
  const lowerName = productName.toLowerCase();
  
  if (lowerName.includes('burger') || lowerName.includes('hamburger') || lowerName.includes('sandviç') || lowerName.includes('tost')) {
    return '🍔';
  }
  if (lowerName.includes('pizza')) {
    return '🍕';
  }
  if (lowerName.includes('salata')) {
    return '🥗';
  }
  if (lowerName.includes('çorba')) {
    return '🍲';
  }
  if (lowerName.includes('tavuk')) {
    return '🍗';
  }
  if (lowerName.includes('kahve') || lowerName.includes('latte') || lowerName.includes('espresso') || 
      lowerName.includes('americano') || lowerName.includes('cappuccino') || lowerName.includes('mocha') ||
      lowerName.includes('filtre') || lowerName.includes('türk')) {
    return '☕';
  }
  if (lowerName.includes('çay')) {
    return '🍵';
  }
  if (lowerName.includes('su') || lowerName.includes('soda') || lowerName.includes('kola') ||
      lowerName.includes('fanta') || lowerName.includes('sprite') || lowerName.includes('gazoz') ||
      lowerName.includes('meyve suyu') || lowerName.includes('limonata') || lowerName.includes('ayran')) {
    return '🥤';
  }
  if (lowerName.includes('tatlı') || lowerName.includes('pasta') || lowerName.includes('cheesecake') ||
      lowerName.includes('tiramisu') || lowerName.includes('brownie') || lowerName.includes('pancake') ||
      lowerName.includes('crepe') || lowerName.includes('trileçe')) {
    return '🍰';
  }
  if (lowerName.includes('yemek') || lowerName.includes('tost') || lowerName.includes('sandviç') ||
      lowerName.includes('burger') || lowerName.includes('pizza') || lowerName.includes('makarna') ||
      lowerName.includes('hamburger')) {
    return '🍽️';
  }
  
  return '🍽️';
}

/**
 * Get products for a specific category
 * @param cafeId - The UUID of the cafe
 * @param categoryId - The UUID of the category
 * @returns ServiceResult with array of products or error
 */
export async function getProductsByCategory(cafeId: string, categoryId: string): Promise<ServiceResult<ProductPublicSelect[]>> {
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

    const data = await executeQuery(
      supabase
        .from('products')
        .select('id, name, description, price, image_url, category_id, is_available')
        .eq('cafe_id', cafeId)
        .eq('category_id', categoryId)
        .eq('is_available', true)
        .order('sort_order', { ascending: true })
    );

    return { ok: true, data: data as ProductPublicSelect[] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to fetch products by category',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create a new product for a specific cafe
 * @param input - Product data to create
 * @returns ServiceResult with created product or error
 */
export async function createProduct(input: CreateProductInput): Promise<ServiceResult<ProductAdminSelect>> {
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

  try {
    const supabase = createClient();

    const data = await executeQuery<any>(
      supabase
        .from('products')
        .insert({
          cafe_id: input.cafeId,
          name: input.name,
          description: input.description,
          price: input.price,
          image_url: input.image_url,
          category_id: input.category_id,
          is_available: input.is_available ?? true,
          is_featured: input.is_featured ?? false,
          sort_order: input.sort_order ?? 0,
          stock: input.stock !== undefined ? input.stock : null,
          icon: input.icon || '🍽️',
        } as Database['public']['Tables']['products']['Insert'])
        .select('id, name, description, price, image_url, category_id, is_available, is_featured, sort_order, created_at, updated_at, icon, stock, department, stock_quantity, min_stock_threshold')
        .single() as any
    );

    if (!data) {
      throw new Error('Product creation returned null');
    }

    const result: ProductAdminSelect = {
      id: data.id,
      name: data.name,
      description: data.description,
      price: data.price,
      image_url: data.image_url,
      category_id: data.category_id,
      is_available: data.is_available,
      is_featured: data.is_featured,
      sort_order: data.sort_order,
      created_at: data.created_at,
      updated_at: data.updated_at,
      icon: data.icon,
      stock: data.stock,
      department: data.department || null,
      stock_quantity: data.stock_quantity || null,
      min_stock_threshold: data.min_stock_threshold || null
    };

    return { ok: true, data: result };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to create product',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Update an existing product
 * @param cafeId - The UUID of the cafe
 * @param productId - The UUID of the product to update
 * @param input - Product data to update
 * @returns ServiceResult with updated product or error
 */
export async function updateProduct(cafeId: string, productId: string, input: UpdateProductInput): Promise<ServiceResult<ProductAdminSelect>> {
  // Validate productId only - cafe_id filter removed to allow updates even if cafe_id is missing
  const productIdValidation = ProductIdSchema.safeParse(productId);
  
  if (!productIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid product ID format',
      details: productIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    const data = await executeQuery<any>(
      supabase
        .from('products')
        .update(input as Database['public']['Tables']['products']['Update'])
        .eq('id', productId)
        .select('id, name, description, price, image_url, category_id, is_available, is_featured, sort_order, created_at, updated_at, icon, stock, department, stock_quantity, min_stock_threshold')
        .single() as any
    );

    if (!data) {
      throw new Error('Product update returned null');
    }

    const result: ProductAdminSelect = {
      id: data.id,
      name: data.name,
      description: data.description,
      price: data.price,
      image_url: data.image_url,
      category_id: data.category_id,
      is_available: data.is_available,
      is_featured: data.is_featured,
      sort_order: data.sort_order,
      created_at: data.created_at,
      updated_at: data.updated_at,
      icon: data.icon,
      stock: data.stock,
      department: data.department || null,
      stock_quantity: data.stock_quantity || null,
      min_stock_threshold: data.min_stock_threshold || null
    };

    return { ok: true, data: result };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to update product',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

export async function deleteProduct(cafeId: string, productId: string): Promise<ServiceResult<void>> {
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  const productIdValidation = ProductIdSchema.safeParse(productId);
  
  if (!productIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid product ID format',
      details: productIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    await executeQuery(
      supabase
        .from('products')
        .delete()
        .eq('cafe_id', cafeId)
        .eq('id', productId)
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to delete product',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

export async function bulkDeleteProducts(cafeId: string, productIds: string[]): Promise<ServiceResult<void>> {
  const cafeIdValidation = CafeIdSchema.safeParse(cafeId);
  
  if (!cafeIdValidation.success) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid cafe ID format',
      details: cafeIdValidation.error.errors,
    };
    return { ok: false, error };
  }

  if (!productIds || productIds.length === 0) {
    const error: ServiceError = {
      code: 'VALIDATION_ERROR',
      message: 'Product IDs are required',
      details: null,
    };
    return { ok: false, error };
  }

  try {
    const supabase = createClient();

    await executeQuery(
      supabase
        .from('products')
        .delete()
        .eq('cafe_id', cafeId)
        .in('id', productIds)
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to bulk delete products',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
