'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { getAllBranches, createBranch, toggleBranchStatus, deleteBranch, CreateBranchInput } from '@/lib/db/services/branchService';
import { logout } from '@/lib/db/services/authService';
import { slugify } from '@/lib/utils/username';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

function SuperAdminContent() {
  const router = useRouter();
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  
  const [branchForm, setBranchForm] = useState({
    slug: '',
    name: '',
    initialPassword: '',
  });

  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchBranches();
  }, []);

  const fetchBranches = async () => {
    setLoading(true);
    const result = await getAllBranches();
    
    if (result.ok) {
      setBranches(result.data);
    } else {
      setError(result.error.message);
    }
    
    setLoading(false);
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);

    const input: CreateBranchInput = {
      slug: slugify(branchForm.slug),
      name: branchForm.name.trim(),
      initialPassword: branchForm.initialPassword,
    };

    const result = await createBranch(input);

    if (result.ok) {
      setBranchForm({ slug: '', name: '', initialPassword: '' });
      setDialogOpen(false);
      fetchBranches();
    } else {
      setError(result.error.message);
    }

    setCreating(false);
  };

  const handleImpersonate = (branchId: string, branchSlug: string) => {
    router.push(`/admin/orders?branch_id=${branchId}`);
  };

  const handleToggleStatus = async (branchId: string, currentStatus: boolean) => {
    const result = await toggleBranchStatus(branchId, !currentStatus);
    if (result.ok) {
      fetchBranches();
    } else {
      setError(result.error.message);
    }
  };

  const handleDeleteBranch = async (branchId: string, branchName: string) => {
    if (!confirm(`"${branchName}" şubesini silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.`)) {
      return;
    }

    const result = await deleteBranch(branchId);
    if (result.ok) {
      fetchBranches();
    } else {
      setError(result.error.message);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedBranches.length === 0) {
      alert('Lütfen silmek için en az bir şube seçin.');
      return;
    }

    if (!confirm(`${selectedBranches.length} şubeyi silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.`)) {
      return;
    }

    let successCount = 0;
    let errorCount = 0;

    for (const branchId of selectedBranches) {
      const result = await deleteBranch(branchId);
      if (result.ok) {
        successCount++;
      } else {
        errorCount++;
      }
    }

    setSelectedBranches([]);
    fetchBranches();

    if (errorCount > 0) {
      setError(`${successCount} şube başarıyla silindi, ${errorCount} şube silinemedi.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">🔧 Süper Admin Paneli</h1>
          <p className="text-muted-foreground">Sistem yönetimi ve kafe denetimi</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary hover:bg-primary/90">
                + Yeni Kafe Ekle
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yeni Kafe Oluştur</DialogTitle>
                <DialogDescription>
                  Sisteme yeni bir kafe ekleyin
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateBranch} className="space-y-4">
                <div>
                  <Label>Şube Slug (Kullanıcı Adı)</Label>
                  <Input
                    value={branchForm.slug}
                    onChange={(e) => setBranchForm({ ...branchForm, slug: e.target.value })}
                    required
                    placeholder="Örn: kafe-adi"
                  />
                </div>
                <div>
                  <Label>Şube Adı</Label>
                  <Input
                    value={branchForm.name}
                    onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                    required
                    placeholder="Örn: Lezzet Durağı"
                  />
                </div>
                <div>
                  <Label>İlk Şifre</Label>
                  <Input
                    type="password"
                    value={branchForm.initialPassword}
                    onChange={(e) => setBranchForm({ ...branchForm, initialPassword: e.target.value })}
                    required
                    minLength={10}
                    autoComplete="new-password"
                    placeholder="En az 10 karakter"
                  />
                </div>
                {error && (
                  <div className="text-sm text-destructive bg-destructive/10 p-3 rounded">
                    {error}
                  </div>
                )}
                <DialogFooter>
                  <Button type="submit" disabled={creating}>
                    {creating ? 'Oluşturuluyor...' : 'Kafe Oluştur'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Button variant="outline" onClick={logout}>
            Çıkış Yap
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Şubeler</CardTitle>
              <CardDescription>Toplam {branches.length} şube</CardDescription>
            </div>
            {selectedBranches.length > 0 && (
              <Button variant="destructive" onClick={handleBulkDelete}>
                🗑️ {selectedBranches.length} Şube Sil
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8">Yükleniyor...</div>
          ) : branches.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Henüz şube eklenmedi
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <input type="checkbox" className="rounded" onChange={(e) => setSelectedBranches(e.target.checked ? branches.map(c => c.id) : [])} />
                  </TableHead>
                  <TableHead>Şube Adı</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Ödeme</TableHead>
                  <TableHead>Kayıt Tarihi</TableHead>
                  <TableHead>İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={selectedBranches.includes(branch.id)}
                        onChange={(e) => e.target.checked ? setSelectedBranches([...selectedBranches, branch.id]) : setSelectedBranches(selectedBranches.filter(id => id !== branch.id))}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{branch.name}</TableCell>
                    <TableCell>{branch.slug}</TableCell>
                    <TableCell><Badge variant={branch.is_active ? 'default' : 'secondary'}>{branch.is_active ? 'Aktif' : 'Pasif'}</Badge></TableCell>
                    <TableCell><Badge variant={branch.is_paid ? 'default' : 'destructive'}>{branch.is_paid ? 'Ödendi' : 'Bekliyor'}</Badge></TableCell>
                    <TableCell>{new Date(branch.created_at).toLocaleDateString('tr-TR')}</TableCell>
                    <TableCell>
                      <div className="flex gap-2 flex-wrap">
                        <Button size="sm" variant={branch.is_active ? 'destructive' : 'default'} onClick={() => handleToggleStatus(branch.id, branch.is_active)}>{branch.is_active ? 'Pasif Yap' : 'Aktif Yap'}</Button>
                        <Button size="sm" variant="outline" onClick={() => router.push(`/admin/settings?branch_id=${branch.id}`)} className="gap-1">⚙️ Ayarlar</Button>
                        <Button size="sm" variant="outline" onClick={() => router.push(`/admin/menu?branch_id=${branch.id}`)} className="gap-1">📋 Menü</Button>
                        <Button size="sm" onClick={() => handleImpersonate(branch.id, branch.slug)} className="gap-1">👁️ Denetle</Button>
                        <Button size="sm" variant="destructive" onClick={() => handleDeleteBranch(branch.id, branch.name)}>🗑️ Sil</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SuperAdminPage() {
  return <Suspense fallback={<div>Yükleniyor...</div>}><SuperAdminContent /></Suspense>;
}
