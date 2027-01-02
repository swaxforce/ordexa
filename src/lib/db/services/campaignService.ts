import { createClient } from '@/lib/supabase/client';
import { Database } from '@/types/supabase';
import { ServiceResult, ServiceError } from '../types';

type CampaignRow = Database['public']['Tables']['campaigns']['Row'];

export interface CreateCampaignInput {
  cafeId?: string; // support legacy key name
  branchId?: string;
  title: string;
  description?: string | null;
  image_url?: string | null;
  icon?: string;
  discount_price?: number;
  is_active?: boolean;
  sort_order?: number;
}

export interface UpdateCampaignInput {
  title?: string;
  description?: string | null;
  image_url?: string | null;
  icon?: string;
  discount_price?: number;
  is_active?: boolean;
  sort_order?: number;
}

/**
 * Get campaigns for a branch
 */
export async function getCampaignsByCafe(branchId: string): Promise<ServiceResult<CampaignRow[]>> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .eq('branch_id', branchId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Kampanyalar getirilemedi',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data: data || [] };
}

/**
 * Create a new campaign
 */
export async function createCampaign(input: CreateCampaignInput): Promise<ServiceResult<CampaignRow>> {
  const supabase = createClient();
  const targetBranchId = input.branchId || input.cafeId;

  if (!targetBranchId) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Branch ID is required' }
    };
  }

  const { data, error } = await supabase
    .from('campaigns')
    .insert({
      branch_id: targetBranchId,
      title: input.title,
      description: input.description || null,
      image_url: input.image_url || null,
      icon: input.icon || '🎉',
      discount_price: input.discount_price || null,
      sort_order: input.sort_order || 0,
      is_active: input.is_active !== undefined ? input.is_active : true,
    })
    .select()
    .single();

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Kampanya oluşturulamadı',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data };
}

/**
 * Update a campaign
 */
export async function updateCampaign(campaignId: string, input: UpdateCampaignInput): Promise<ServiceResult<CampaignRow>> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('campaigns')
    .update(input)
    .eq('id', campaignId)
    .select()
    .single();

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Kampanya güncellenemedi',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data };
}

/**
 * Delete a campaign
 */
export async function deleteCampaign(campaignId: string): Promise<ServiceResult<void>> {
  const supabase = createClient();

  const { error } = await supabase
    .from('campaigns')
    .update({ is_active: false })
    .eq('id', campaignId);

  if (error) {
    const serviceError: ServiceError = {
      code: 'DATABASE_ERROR',
      message: 'Kampanya silinemedi',
      details: error.message,
    };
    return { ok: false, error: serviceError };
  }

  return { ok: true, data: undefined };
}
