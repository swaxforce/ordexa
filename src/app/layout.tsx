import type { Metadata } from "next"
import { Fraunces, IBM_Plex_Mono, Inter } from "next/font/google"
import "./globals.css"
import { Footer } from "@/components/Footer"
import { Toaster } from "@/components/ui/toaster"

// Yazı tipleri siteyle birlikte sunulur; ziyaretçinin tarayıcısı Google'a bağlanmaz
const body = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-body" })
const heading = Fraunces({ subsets: ["latin", "latin-ext"], variable: "--font-heading" })
const mono = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], variable: "--font-mono" })

export const metadata: Metadata = {
  title: { default: "Ordexa: Kafe adisyon ve QR sipariş", template: "%s | Ordexa" },
  description: "Modern kafe yönetim ve QR sipariş sistemi",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="tr" className={`${body.variable} ${heading.variable} ${mono.variable}`}>
      <body>
        <div className="flex min-h-screen flex-col bg-background">
          <main className="flex-1">{children}</main>
          <Footer />
          <Toaster />
        </div>
      </body>
    </html>
  )
}
