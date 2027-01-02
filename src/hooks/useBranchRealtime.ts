'use client';

import { useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';

const FALLBACK_MS = 30000;

/**
 * Şubenin verilen tablolarında değişiklik olunca `onChange` çağırır.
 * Anlık bağlantı koparsa sipariş kaçmasın diye ayrıca düzenli yeniler.
 */
export function useBranchRealtime(branchId: string | null, tables: string[], onChange: (table: string, event: string) => void) {
  const callback = useRef(onChange);
  callback.current = onChange;
  const key = tables.join(',');

  useEffect(() => {
    if (!branchId) return;
    const supabase = createClient();
    const channel = supabase.channel(`branch-${branchId}-${key}-${Math.random().toString(36).slice(2)}`);
    key.split(',').forEach((table) => {
      channel.on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table, filter: `branch_id=eq.${branchId}` },
        (payload: { eventType: string }) => callback.current(table, payload.eventType)
      );
    });
    channel.subscribe();
    const timer = setInterval(() => { if (!document.hidden) callback.current('', 'POLL'); }, FALLBACK_MS);

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [branchId, key]);
}
