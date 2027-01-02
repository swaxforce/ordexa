import test from 'node:test';
import assert from 'node:assert/strict';
import { cartCount, cartTotals, changeQuantity, matchesSearch, restoreCart } from '../src/lib/cart.ts';
import { parseMenuLine, parsePrice, parseStock } from '../src/lib/utils/menuParse.ts';
import { slugify, usernameToEmail } from '../src/lib/utils/username.ts';
import { escapeHtml } from '../src/lib/utils/html.ts';

const latte = { id: 'a', name: 'Latte', price: 120.5 };

test('sepet: ekleme, azaltma, silme ve üst sınır', () => {
  let cart = changeQuantity([], latte, 1);
  cart = changeQuantity(cart, latte, 1);
  assert.equal(cartCount(cart), 2);
  assert.equal(cartCount(changeQuantity(cart, latte, 100)), 50);
  assert.deepEqual(changeQuantity(changeQuantity(cart, latte, -1), latte, -1), []);
  assert.deepEqual(changeQuantity([], latte, -1), []);
});

test('sepet: sayfa yenilenince güncel menüyle geri gelir', () => {
  const menu = [{ ...latte, price: 130, is_available: true }, { id: 'b', name: 'Kek', price: 50, is_available: false }];
  const saved = [{ id: 'a', quantity: 2 }, { id: 'b', quantity: 1 }, { id: 'silinmiş', quantity: 1 }, { id: 'a', quantity: 'x' }];
  assert.deepEqual(restoreCart(saved, menu), [{ id: 'a', name: 'Latte', price: 130, quantity: 2 }]);
  assert.deepEqual(restoreCart([], menu), []);
});

test('menüde arama: büyük harf ve Türkçe karakter farkı gözetmez', () => {
  const product = { name: 'Buzlu Çay', description: 'IHLAMUR ve limon' };
  for (const text of ['çay', 'CAY', ' buzlu ', 'ıhlamur', 'ihlamur', 'İHLAMUR']) assert.ok(matchesSearch(product, text), text);
  assert.ok(!matchesSearch(product, 'kahve'));
});

test('sepet: indirim KDV matrahından önce düşer (place_order ile aynı)', () => {
  const cart = [{ id: 'a', name: 'Kahve', price: 100, quantity: 2 }, { id: 'b', name: 'Kek', price: 50, quantity: 1 }];
  assert.deepEqual(cartTotals(cart, { taxRate: 10, showTax: true, discount: 50 }), { subtotal: 250, discount: 50, tax: 20, total: 220 });
  assert.equal(cartTotals(cart, { taxRate: 10, showTax: false }).total, 250);
  assert.equal(cartTotals(cart, { taxRate: 10, showTax: true, discount: 999 }).total, 0);
});

test('fiyat: Türkçe yazımlar kuruş kaybetmeden okunur', () => {
  for (const [text, price] of [['12,50', 12.5], ['1.250,00 ₺', 1250], ['1.250', 1250], ['45.5 TL', 45.5], ['80', 80], [75.25, 75.25], ['', 0], ['bedava', 0], [-5, 0]]) {
    assert.equal(parsePrice(text), price, String(text));
  }
});

test('menü satırı ad ve fiyata ayrılır', () => {
  assert.deepEqual(parseMenuLine('Türk Kahvesi 80 TL'), { name: 'Türk Kahvesi', price: 80 });
  assert.deepEqual(parseMenuLine('Latte - 120,50₺'), { name: 'Latte', price: 120.5 });
  assert.deepEqual(parseMenuLine('7 Çeşit Kahvaltı 1.250,00'), { name: '7 Çeşit Kahvaltı', price: 1250 });
  assert.equal(parseMenuLine('Sıcak İçecekler').price, 0);
});

test('stok: boş bırakılan ürün "tükendi" sayılmaz', () => {
  assert.equal(parseStock(''), null);
  assert.equal(parseStock(undefined), null);
  assert.equal(parseStock('0'), 0);
  assert.equal(parseStock(12), 12);
});

test('kullanıcı adı: kafe açma ve giriş aynı e-postayı üretir', () => {
  assert.equal(slugify('Şirin Çay Evi İstanbul'), 'sirin-cay-evi-istanbul');
  assert.equal(usernameToEmail(' Deneme-Kafe '), 'deneme-kafe@cafe.local');
  assert.equal(usernameToEmail('Biri@ornek.test'), 'biri@ornek.test');
});

test('fişe gömülen müşteri notu HTML olarak çalışmaz', () => {
  assert.equal(escapeHtml('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
  assert.equal(escapeHtml(null), '');
});
