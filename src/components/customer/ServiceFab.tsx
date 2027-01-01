'use client';

import { useState } from 'react';
import { PublicMenu, requestService, ServiceType } from '@/lib/db/services/customerService';

export default function ServiceFab({ token, settings, color, raised }: {
  token: string; settings: PublicMenu['settings']; color: string; raised: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const options: { type: ServiceType; label: string }[] = [
    ...(settings.waiter_call ? [{ type: 'waiter' as const, label: 'Garson çağır' }] : []),
    ...(settings.bill_request && settings.bill_request_type !== 'card' ? [{ type: 'bill_cash' as const, label: 'Hesap iste (nakit)' }] : []),
    ...(settings.bill_request && settings.bill_request_type !== 'cash' ? [{ type: 'bill_card' as const, label: 'Hesap iste (kart)' }] : []),
  ];
  if (options.length === 0) return null;

  const send = async (type: ServiceType) => {
    setBusy(true);
    const result = await requestService(token, type);
    setMessage(result.ok ? 'İsteğiniz iletildi, birazdan yanınızdayız.' : result.error.message);
    setBusy(false);
    setOpen(false);
    setTimeout(() => setMessage(null), 5000);
  };

  return (
    <div className={`fixed right-4 z-30 flex flex-col items-end gap-3 ${raised ? 'bottom-24' : 'bottom-4'}`}>
      <p role="status" className={message ? 'max-w-[16rem] rounded-button bg-foreground px-4 py-3 text-sm text-background shadow-md' : 'sr-only'}>{message}</p>
      {open && options.map((option) => (
        <button key={option.type} type="button" disabled={busy} onClick={() => send(option.type)}
          className="h-12 rounded-pill border border-border bg-card px-5 font-medium shadow-md disabled:opacity-60">
          {option.label}
        </button>
      ))}
      <button type="button" aria-expanded={open} aria-label={open ? 'Kapat' : 'Garson çağır ya da hesap iste'} onClick={() => setOpen(!open)}
        className="h-14 w-14 rounded-pill text-2xl text-white shadow-md" style={{ backgroundColor: color }}>
        {open ? '✕' : '🔔'}
      </button>
    </div>
  );
}
