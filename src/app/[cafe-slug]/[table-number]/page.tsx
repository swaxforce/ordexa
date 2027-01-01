import { CustomerMenu } from '@/components/customer/CustomerMenu';

/**
 * Eski QR adresi (/kafe-adi/masa-no). Tahmin edilebildiği için buradan sipariş
 * alınmaz; yalnız menü gösterilir. Sipariş için masadaki yeni QR gerekir.
 */
export default async function LegacyMenuPage({ params }: { params: Promise<{ 'cafe-slug': string }> }) {
  return <CustomerMenu slug={decodeURIComponent((await params)['cafe-slug'])} />;
}
