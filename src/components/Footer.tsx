export function Footer() {
  return (
    <footer className="border-t bg-muted/50">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} Ordexa. Tüm hakları saklıdır.</p>
          <p className="mt-2">Profesyonel Kafe Adisyon ve QR Sipariş Sistemi</p>
        </div>
      </div>
    </footer>
  )
}
