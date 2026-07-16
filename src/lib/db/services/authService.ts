import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';
import { executeQuery } from './base';

// Types
type CafeRow = Database['public']['Tables']['cafes']['Row'];
type ProfileRow = Database['public']['Tables']['profiles']['Row'];

export interface LoginInput {
  username: string;
  password: string;
}

export interface ChangePasswordInput {
  cafeId: string;
  currentPassword: string;
  newPassword: string;
}

export interface CreateCafeInput {
  slug: string;
  name: string;
  initialPassword: string;
}

export interface LoginResult {
  success: boolean;
  role: 'super_admin' | 'cafe_admin' | null;
  cafeId?: string;
  cafeSlug?: string;
  firstLogin?: boolean;
  profileId?: string;
}

// Super admin credentials (hardcoded for demo)
const SUPER_ADMIN_USERNAME = 'admin';
const SUPER_ADMIN_PASSWORD = 'admin';

/**
 * Login with username and password
 */
export async function login(input: LoginInput): Promise<ServiceResult<LoginResult>> {
  const supabase = createClient();

  // Check for super admin
  if (input.username === SUPER_ADMIN_USERNAME && input.password === SUPER_ADMIN_PASSWORD) {
    return {
      ok: true,
      data: {
        success: true,
        role: 'super_admin',
      },
    };
  }

  // For cafe login, we need to find the cafe by slug (username)
  try {
    const cafe = await executeQuery<any>(
      supabase
        .from('cafes')
        .select('id, slug, initial_password, is_paid')
        .eq('slug', input.username)
        .single()
    );

    if (!cafe) {
      const serviceError: ServiceError = {
        code: 'INVALID_CREDENTIALS',
        message: 'Geçersiz kullanıcı adı veya şifre',
      };
      return { ok: false, error: serviceError };
    }

    // Check if password matches initial password
    if (input.password !== cafe.initial_password) {
      const serviceError: ServiceError = {
        code: 'INVALID_CREDENTIALS',
        message: 'Geçersiz kullanıcı adı veya şifre',
      };
      return { ok: false, error: serviceError };
    }

    // Check if cafe is paid
    if (!cafe.is_paid) {
      const serviceError: ServiceError = {
        code: 'PAYMENT_REQUIRED',
        message: 'Lütfen ödeme yapın',
      };
      return { ok: false, error: serviceError };
    }

    // Find or create profile for this cafe
    let profile;
    try {
      profile = await executeQuery<any>(
        supabase
          .from('profiles')
          .select('*')
          .eq('cafe_id', cafe.id)
          .eq('role', 'cafe_admin')
          .single()
      );
    } catch (error) {
      console.log('Profile not found, creating new profile');
      // Create profile if it doesn't exist
      const newProfile = await executeQuery<any>(
        supabase
          .from('profiles')
          .insert({
            id: crypto.randomUUID(),
            email: `${cafe.slug}@cafe.local`,
            cafe_id: cafe.id,
            role: 'cafe_admin',
            password: cafe.initial_password,
            first_login: false,
          })
          .select()
          .single()
      );

      if (!newProfile) {
        throw new Error('New profile creation returned null');
      }

      return {
        ok: true,
        data: {
          success: true,
          role: 'cafe_admin',
          cafeId: cafe.id,
          cafeSlug: cafe.slug,
          firstLogin: false,
          profileId: newProfile.id,
        },
      };
    }

    if (!profile) {
      throw new Error('Profile not found');
    }

    return {
      ok: true,
      data: {
        success: true,
        role: 'cafe_admin',
        cafeId: cafe.id,
        cafeSlug: cafe.slug,
        firstLogin: profile.first_login,
        profileId: profile.id,
      },
    };
  } catch (error) {
    console.error('Login error:', error);
    const serviceError: ServiceError = {
      code: 'INVALID_CREDENTIALS',
      message: error instanceof Error ? error.message : 'Geçersiz kullanıcı adı veya şifre',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Change password for cafe admin
 */
export async function changePassword(input: ChangePasswordInput): Promise<ServiceResult<void>> {
  const supabase = createClient();

  try {
    // Get current profile
    const profile = await executeQuery<any>(
      supabase
        .from('profiles')
        .select('*')
        .eq('cafe_id', input.cafeId)
        .eq('role', 'admin')
        .single()
    );

    if (!profile) {
      const serviceError: ServiceError = {
        code: 'NOT_FOUND',
        message: 'Profil bulunamadı',
      };
      return { ok: false, error: serviceError };
    }

    // Verify current password
    if (profile.password !== input.currentPassword) {
      const serviceError: ServiceError = {
        code: 'INVALID_PASSWORD',
        message: 'Mevcut şifre hatalı',
      };
      return { ok: false, error: serviceError };
    }

    // Update password in profile
    await executeQuery(
      supabase
        .from('profiles')
        .update({
          password: input.newPassword,
          first_login: false,
        })
        .eq('id', profile.id)
        .select()
        .single()
    );

    // Update cafe initial password as well
    await executeQuery(
      supabase
        .from('cafes')
        .update({
          initial_password: input.newPassword,
        })
        .eq('id', input.cafeId)
        .select()
        .single()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Şifre güncellenemedi',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get all cafes (for super admin)
 */
export async function getAllCafes(): Promise<ServiceResult<CafeRow[]>> {
  const supabase = createClient();

  try {
    const data = await executeQuery<CafeRow[]>(
      supabase
        .from('cafes')
        .select('*')
        .order('created_at', { ascending: false })
    );

    return { ok: true, data: data || [] };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Kafeler getirilemedi',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create new cafe (for super admin)
 */
export async function createCafe(input: CreateCafeInput): Promise<ServiceResult<CafeRow>> {
  const supabase = createClient();

  try {
    const data = await executeQuery<CafeRow>(
      supabase
        .from('cafes')
        .insert({
          slug: input.slug,
          name: input.name,
          initial_password: input.initialPassword,
          is_paid: true,
        })
        .select()
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Kafe oluşturulamadı',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Toggle cafe status (active/inactive)
 */
export async function toggleCafeStatus(cafeId: string, isActive: boolean): Promise<ServiceResult<void>> {
  const supabase = createClient();

  try {
    await executeQuery(
      supabase
        .from('cafes')
        .update({ is_active: isActive })
        .eq('id', cafeId)
        .select()
        .single()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Kafe durumu güncellenemedi',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Delete a cafe (soft delete)
 */
export async function deleteCafe(cafeId: string): Promise<ServiceResult<void>> {
  const supabase = createClient();

  try {
    await executeQuery(
      supabase
        .from('cafes')
        .update({ deleted_at: new Date().toISOString() } as any)
        .eq('id', cafeId)
        .select()
        .single()
    );

    return { ok: true, data: undefined };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Kafe silinemedi',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Get cafe by slug
 */
export async function getCafeBySlug(slug: string): Promise<ServiceResult<CafeRow>> {
  const supabase = createClient();

  try {
    const data = await executeQuery<CafeRow>(
      supabase
        .from('cafes')
        .select('*')
        .eq('slug', slug)
        .single()
    );

    return { ok: true, data };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'NOT_FOUND',
      message: error instanceof Error ? error.message : 'Kafe bulunamadı',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}

/**
 * Create cafe and link profile via RPC
 * @param userId - The user ID from Supabase auth
 * @param cafeName - The name of the cafe to create
 * @returns ServiceResult with cafe ID or error
 */
export async function createCafeAndLinkProfile(
  userId: string,
  cafeName: string
): Promise<ServiceResult<string>> {
  const supabase = createClient();

  try {
    const data = await executeQuery<string>(
      (supabase as any).rpc('create_cafe_and_link_profile', {
        p_user_id: userId,
        p_cafe_name: cafeName,
      })
    );

    // RPC returns the cafe_id
    return { ok: true, data: data as string };
  } catch (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: error instanceof Error ? error.message : 'Failed to create cafe and link profile',
      details: error instanceof Error ? error.message : String(error),
    };
    return { ok: false, error: serviceError };
  }
}
