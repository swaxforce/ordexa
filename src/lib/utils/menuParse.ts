/**
 * "12,50", "1.250,00 ₺", "1250 TL" gibi yazılmış fiyatı sayıya çevirir; okunamazsa 0.
 * Türkçe yazımda nokta binlik, virgül ondalıktır; tek noktadan sonra 1-2 hane varsa ondalık sayılır.
 */
export function parsePrice(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
  let text = String(value ?? '').replace(/[^\d.,]/g, '');
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  const price = Number(text);
  return Number.isFinite(price) && price > 0 ? price : 0;
}

/** Boş stok "takip edilmiyor" (null) demektir; 0 ise tükendi. */
export function parseStock(value: unknown): number | null {
  const text = String(value ?? '').trim();
  return /^\d+$/.test(text) ? Number(text) : null;
}

/** "Türk Kahvesi 80 TL" satırını ad ve fiyata ayırır. */
export function parseMenuLine(line: string): { name: string; price: number } {
  const match = line.trim().match(/^(.*?)[\s:;|–-]*(\d[\d.,]*)\s*(?:TL|₺)?$/i);
  if (!match) return { name: line.trim(), price: 0 };
  return { name: match[1].trim(), price: parsePrice(match[2]) };
}
