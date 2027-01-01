'use client';

import { useState, Suspense } from 'react';
import { login, LoginInput } from '@/lib/db/services/authService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export const dynamic = 'force-dynamic';

function LoginContent() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const input: LoginInput = { username, password };
    const result = await login(input);

    if (result.ok) {
      // Tam yükleme: middleware yeni oturum çerezini görsün
      window.location.assign(result.data.home);
      return;
    }

    setError(result.error.message);
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">🍽️ Ordexa Admin</CardTitle>
          <CardDescription>
            Kafe yönetim paneline giriş yapın
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="username">Kullanıcı Adı</Label>
              <Input
                id="username"
                autoComplete="username"
                autoCapitalize="none"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="Örn: test-kafe"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Şifre</Label>
                <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}
                  className="-my-2 px-1 py-2 text-sm text-muted-foreground underline">
                  {showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                </button>
              </div>
              <Input
                id="password"
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••"
              />
            </div>
            {error && (
              <div role="alert" className="text-sm text-destructive bg-destructive/10 p-3 rounded">
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Yükleniyor...</div>}>
      <LoginContent />
    </Suspense>
  );
}
