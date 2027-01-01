/** Sepet ve tutar hesapları. Gerçek tutarı veritabanı (place_order) belirler; burası yalnız önizlemedir. */
export interface CartLine {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

const MAX_QUANTITY = 50;
const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function changeQuantity(cart: CartLine[], product: Omit<CartLine, 'quantity'>, delta: number): CartLine[] {
  const current = cart.find((line) => line.id === product.id);
  const quantity = Math.min(MAX_QUANTITY, (current?.quantity ?? 0) + delta);
  if (quantity <= 0) return cart.filter((line) => line.id !== product.id);
  if (!current) return [...cart, { id: product.id, name: product.name, price: product.price, quantity }];
  return cart.map((line) => (line.id === product.id ? { ...line, quantity } : line));
}

/** Saklanan sepeti güncel menüyle eşler: kalkan ya da tükenen ürün düşer, ad ve fiyat menüden gelir. */
export function restoreCart(
  saved: { id: string; quantity: number }[],
  products: { id: string; name: string; price: number; is_available: boolean }[],
): CartLine[] {
  return saved.reduce<CartLine[]>((cart, { id, quantity }) => {
    const product = products.find((item) => item.id === id && item.is_available);
    return product && Number.isInteger(quantity) ? changeQuantity(cart, product, quantity) : cart;
  }, []);
}

// "ICE", "İce", "çay" ve "cay" aynı sonucu versin
const searchKey = (text: string) =>
  text.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const matchesSearch = (product: { name: string; description?: string | null }, search: string) =>
  searchKey(`${product.name} ${product.description ?? ''}`).includes(searchKey(search.trim()));

export const cartCount = (cart: CartLine[]) => cart.reduce((sum, line) => sum + line.quantity, 0);

export function cartTotals(cart: CartLine[], { taxRate, showTax, discount = 0 }: { taxRate: number; showTax: boolean; discount?: number }) {
  const subtotal = round(cart.reduce((sum, line) => sum + line.price * line.quantity, 0));
  const applied = Math.min(discount, subtotal);
  const tax = showTax ? round(((subtotal - applied) * taxRate) / 100) : 0;
  return { subtotal, discount: applied, tax, total: round(subtotal - applied + tax) };
}

export const formatPrice = (value: number) =>
  `${Number(value).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
