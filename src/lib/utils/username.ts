export const BRANCH_EMAIL_DOMAIN = 'cafe.local';

/** Kafeler e-posta yerine kısa adla girer; Supabase Auth ise e-posta ister. */
export function usernameToEmail(username: string): string {
  const value = username.trim().toLowerCase();
  return value.includes('@') ? value : `${value}@${BRANCH_EMAIL_DOMAIN}`;
}

/** Türkçe harfleri de çevirerek adres çubuğuna uygun kısa ad üretir. */
export function slugify(text: string): string {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşü]/g, (letter) => map[letter])
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
