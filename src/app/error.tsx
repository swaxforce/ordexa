'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);

  return (
    <div role="alert" className="mx-auto max-w-md space-y-4 p-4 py-24 text-center">
      <h1 className="text-2xl font-medium">Bir şeyler ters gitti</h1>
      <p className="text-muted-foreground">Sayfa açılamadı. İnternetinizi kontrol edip yeniden deneyin.</p>
      <Button onClick={reset}>Tekrar dene</Button>
    </div>
  );
}
