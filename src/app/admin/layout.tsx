'use client';

import { Sidebar } from "@/components/Sidebar"
import { usePathname, useSearchParams } from "next/navigation"
import { Suspense } from "react"

// Oturum denetimi middleware'de, veri yetkisi veritabanı kurallarında yapılır.
function AdminContent({ children }: { children: React.ReactNode }) {
  const branchId = useSearchParams().get('branch_id')
  const pathname = usePathname()

  if (pathname === '/admin' || pathname === '/admin/login') return <>{children}</>

  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar branchId={branchId} />
      <div className="min-w-0 flex-1 lg:ml-[280px]">
        <div className="container mx-auto px-4 pb-8 pt-20 lg:px-6 lg:pt-8 xl:px-8">
          {children}
        </div>
      </div>
    </div>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center">Yükleniyor...</div>}>
      <AdminContent>{children}</AdminContent>
    </Suspense>
  )
}
