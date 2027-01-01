'use client';

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { logout } from "@/lib/db/services/authService"

const LINKS = [
  { path: '/admin/orders', label: 'Siparişler' },
  { path: '/admin/tables', label: 'Masalar' },
  { path: '/admin/kitchen', label: 'Mutfak' },
  { path: '/admin/bar', label: 'Bar' },
  { path: '/admin/waiter', label: 'Garson' },
  { path: '/admin/menu', label: 'Menü Yönetimi' },
  { path: '/admin/analytics', label: 'Analitik' },
  { path: '/admin/settings', label: 'Ayarlar' },
]

export function Sidebar({ branchId }: { branchId: string | null }) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    const label = LINKS.find(({ path }) => path === pathname)?.label ?? 'Yönetim'
    document.title = `${label} | Ordexa`
  }, [pathname])

  return (
    <>
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Button
          onClick={() => setIsOpen(!isOpen)}
          size="lg"
          aria-label={isOpen ? 'Menüyü kapat' : 'Menüyü aç'}
          aria-expanded={isOpen}
          className="rounded-button shadow-sm"
        >
          {isOpen ? '✕' : '☰'}
        </Button>
      </div>

      <aside className={`
        fixed left-0 top-0 h-full w-[280px] bg-card shadow-sm z-40
        transform transition-transform duration-300 ease-in-out
        ${isOpen ? 'translate-x-0' : '-translate-x-full invisible'}
        lg:translate-x-0 lg:visible
      `}>
        <div className="flex h-full flex-col gap-6 overflow-y-auto p-6 pt-20 lg:pt-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary rounded-button flex items-center justify-center">
              <span className="text-white font-bold text-xl">O</span>
            </div>
            <span className="text-2xl font-heading font-medium text-foreground">Ordexa</span>
          </div>

          <div>
            <Badge variant="outline" className="bg-primary/10 border-primary/20 text-primary px-4 py-2 rounded-pill text-sm uppercase tracking-wider">
              Yönetim Paneli
            </Badge>
          </div>

          <nav className="flex-1 space-y-2">
            {branchId && LINKS.map(({ path, label }) => {
              const active = pathname === path
              return (
                <Button key={path} asChild variant={active ? 'default' : 'ghost'} className="w-full justify-start rounded-button">
                  <Link href={`${path}?branch_id=${branchId}`} aria-current={active ? 'page' : undefined} onClick={() => setIsOpen(false)}>
                    {label}
                  </Link>
                </Button>
              )
            })}
            <Button variant="outline" className="w-full justify-start rounded-button" onClick={logout}>
              Çıkış
            </Button>
          </nav>
        </div>
      </aside>

      {isOpen && (
        <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setIsOpen(false)} />
      )}
    </>
  )
}
