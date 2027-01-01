import { CustomerMenu } from '@/components/customer/CustomerMenu';

/** Masadaki QR kodun açtığı sayfa. */
export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  return <CustomerMenu token={(await params).token} />;
}
