import { createClient } from '@/lib/supabase/client';
import { ServiceResult } from '../types';

export interface BranchAdminSelect {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  is_paid: boolean;
  created_at: string;
}

export interface CreateBranchInput {
  slug: string;
  name: string;
  initialPassword: string;
}

export async function getAllBranches(): Promise<ServiceResult<BranchAdminSelect[]>> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('branches')
    .select('id, name, slug, is_active, is_paid, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    return { ok: false, error: { code: 'DATABASE_ERROR', message: 'Şubeler getirilemedi', details: error.message } };
  }
  return { ok: true, data: data || [] };
}

export async function createBranch(input: CreateBranchInput): Promise<ServiceResult<void>> {
  // Yönetici hesabı açmak servis anahtarı ister; bu yüzden sunucuda yapılır.
  const response = await fetch('/api/admin/branches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    return { ok: false, error: { code: 'CREATE_FAILED', message: body?.error || 'Kafe oluşturulamadı' } };
  }
  return { ok: true, data: undefined };
}

export async function toggleBranchStatus(branchId: string, newStatus: boolean): Promise<ServiceResult<void>> {
  const supabase = createClient();
  const { error } = await supabase
    .from('branches')
    .update({ is_active: newStatus })
    .eq('id', branchId);

  if (error) {
    return { ok: false, error: { code: 'DATABASE_ERROR', message: 'Şube durumu güncellenemedi', details: error.message } };
  }
  return { ok: true, data: undefined };
}

export async function deleteBranch(branchId: string): Promise<ServiceResult<void>> {
  const supabase = createClient();
  const { error } = await supabase
    .from('branches')
    .delete()
    .eq('id', branchId);

  if (error) {
    return { ok: false, error: { code: 'DATABASE_ERROR', message: 'Şube silinemedi', details: error.message } };
  }
  return { ok: true, data: undefined };
}
