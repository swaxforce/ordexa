-- Erişim kuralları ve sipariş fonksiyonları. Hata olursa psql sıfırdan farklı kodla çıkar.
\set ON_ERROR_STOP on
BEGIN;

-- Yardımcılar ---------------------------------------------------------------
CREATE SCHEMA t;
GRANT USAGE ON SCHEMA t TO anon, authenticated;
CREATE FUNCTION t.ok(cond BOOLEAN, label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'BAŞARISIZ: %', label; END IF; RAISE NOTICE 'ok - %', label; END $$;
CREATE FUNCTION t.denied(stmt TEXT, label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE n BIGINT;
BEGIN
  BEGIN EXECUTE stmt; GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege OR raise_exception OR check_violation THEN RAISE NOTICE 'ok - %', label; RETURN; END;
  IF n > 0 THEN RAISE EXCEPTION 'BAŞARISIZ (izin verildi): %', label; END IF;
  RAISE NOTICE 'ok - %', label;
END $$;
CREATE FUNCTION t.login(uid TEXT) RETURNS VOID LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', uid, true); $$;

-- İki ayrı kafe ---------------------------------------------------------------
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000000aa', 'yonetici@ornek.test'),
  ('00000000-0000-4000-8000-000000000001', 'kafe-a@cafe.local'),
  ('00000000-0000-4000-8000-000000000002', 'kafe-b@cafe.local'),
  ('00000000-0000-4000-8000-000000000003', 'garson-a@cafe.local'),
  ('00000000-0000-4000-8000-000000000004', 'yabanci@ornek.test');
UPDATE profiles SET is_platform_admin = true WHERE email = 'yonetici@ornek.test';

SET LOCAL ROLE authenticated;
SELECT t.login('00000000-0000-4000-8000-0000000000aa');
SELECT create_organization_with_branch('A', 'Kafe A', 'kafe-a', 'kafe-a@cafe.local', 'A Sahibi', 2);
SELECT create_organization_with_branch('B', 'Kafe B', 'kafe-b', 'kafe-b@cafe.local', 'B Sahibi', 1);
RESET ROLE;

CREATE TABLE t.v AS SELECT
  (SELECT id FROM branches WHERE slug = 'kafe-a') AS a,
  (SELECT id FROM branches WHERE slug = 'kafe-b') AS b,
  (SELECT public_token FROM tables JOIN branches ON branches.id = branch_id WHERE slug = 'kafe-a' AND table_number = '1') AS ta,
  (SELECT public_token FROM tables JOIN branches ON branches.id = branch_id WHERE slug = 'kafe-b') AS tb,
  (SELECT tables.id FROM tables JOIN branches ON branches.id = branch_id WHERE slug = 'kafe-b') AS tb_id,
  '10000000-0000-4000-8000-000000000001'::UUID AS kahve, '10000000-0000-4000-8000-000000000002'::UUID AS kek,
  '10000000-0000-4000-8000-000000000003'::UUID AS b_urun, NULL::UUID AS o, NULL::UUID AS ob;
GRANT SELECT ON t.v TO anon, authenticated;
INSERT INTO branch_memberships (branch_id, profile_id, role) SELECT a, '00000000-0000-4000-8000-000000000003', 'staff' FROM t.v;
INSERT INTO products (id, branch_id, name, price, stock, department)
  SELECT kahve, a, 'Kahve', 100, NULL::INT, 'bar' FROM t.v
  UNION ALL SELECT kek, a, 'Kek', 50, 3, 'kitchen' FROM t.v UNION ALL SELECT b_urun, b, 'B Ürünü', 10, NULL, 'kitchen' FROM t.v;
UPDATE branches SET tax_rate = 10;
INSERT INTO coupons (branch_id, code, discount_type, discount_amount, max_usages) SELECT a, 'YUZDE20', 'percentage', 20, 1 FROM t.v;

-- Müşteri (girişsiz) ----------------------------------------------------------
SELECT t.login('');
SET LOCAL ROLE anon;
SELECT t.denied('SELECT * FROM ' || x, 'girişsiz okunamaz: ' || x) FROM unnest(ARRAY[
  'orders','order_items','service_calls','profiles','branches','tables','products','coupons','reviews',
  'monthly_revenue','order_history','branch_memberships','payments','platform_audit_logs']) x;
SELECT t.denied('INSERT INTO orders (branch_id, order_number, total_amount, tax_amount, final_amount) SELECT a, ''x'', 0, 0, 0 FROM t.v', 'girişsiz doğrudan sipariş yazamaz');
SELECT t.denied('SELECT close_order(gen_random_uuid(), ''cash'')', 'girişsiz hesap kapatamaz');
SELECT t.denied('SELECT coupon_discount(a, ''YUZDE20'', 100) FROM t.v', 'iç fonksiyon dışarıdan çağrılamaz');

SELECT t.ok(get_public_menu(ta)->'table'->>'number' = '1' AND jsonb_array_length(get_public_menu(ta)->'products') = 2, 'QR ile yalnız kendi kafesinin menüsü gelir') FROM t.v;
SELECT t.ok(get_public_menu(NULL, 'kafe-a')->'table' = 'null'::jsonb, 'kafe adresiyle masa bilgisi gelmez');
SELECT t.ok(position(ta::text IN get_public_menu(NULL, 'kafe-a')::text) = 0, 'menü masa tokenı sızdırmaz') FROM t.v;
SELECT t.ok(get_public_menu(gen_random_uuid())->>'error' = 'not_found', 'yanlış QR reddedilir');

SELECT t.ok(place_order(ta, jsonb_build_array(jsonb_build_object('product_id', b_urun, 'quantity', 1)))->>'error' = 'invalid_items', 'başka kafenin ürünü sipariş edilemez') FROM t.v;
SELECT t.ok(place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kahve, 'quantity', -5)))->>'error' = 'invalid_items', 'eksi adet reddedilir') FROM t.v;
SELECT t.ok(place_order(ta, '[]')->>'error' = 'invalid_items' AND place_order(ta, '{}')->>'error' = 'invalid_items' AND place_order(ta, '[{"product_id":"x"}]')->>'error' = 'invalid_items', 'bozuk sepet reddedilir') FROM t.v;
SELECT t.ok(place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kek, 'quantity', 2), jsonb_build_object('product_id', kek, 'quantity', 2)))->>'error' = 'out_of_stock', 'bölünmüş satırla stok aşılamaz') FROM t.v;
SELECT t.ok(check_coupon(ta, 'yuzde20', 250)->>'discount' = '50.00', 'yüzde kupon doğru hesaplanır') FROM t.v;
SELECT t.ok(check_coupon(tb, 'YUZDE20', 250)->>'error' = 'invalid_coupon', 'kupon başka kafede geçmez') FROM t.v;
RESET ROLE;

-- Gerçek sipariş: 2 kahve + 1 kek = 250, %20 indirim = 200, %10 KDV = 220
SET LOCAL ROLE anon;
SELECT place_order(ta, jsonb_build_array(
  jsonb_build_object('product_id', kahve, 'quantity', 2, 'unit_price', 0.01, 'note', 'şekersiz'),
  jsonb_build_object('product_id', kek, 'quantity', 1)), 'Cam kenarı', 'yuzde20')->>'order_id' AS oid FROM t.v \gset
SELECT t.ok(get_order_status(:'oid')->>'final_amount' = '220.00', 'tutarı sunucu hesaplar, istemci fiyatı yok sayılır');
SELECT t.ok(place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kahve, 'quantity', 1)), NULL, 'YUZDE20')->>'error' = 'invalid_coupon', 'tek kullanımlık kupon ikinci kez geçmez') FROM t.v;
SELECT place_order(tb, jsonb_build_array(jsonb_build_object('product_id', b_urun, 'quantity', 1)))->>'order_id' AS obid FROM t.v \gset
SELECT t.ok(submit_review(:'oid', 5)->>'error' = 'not_allowed', 'servis edilmemiş sipariş puanlanamaz');
SELECT t.ok(request_service(ta, 'waiter')->>'success' = 'true' AND request_service(ta, 'waiter')->>'success' = 'true', 'garson çağrılır') FROM t.v;
SELECT t.ok(request_service(ta, 'hack')->>'error' = 'service_closed', 'bilinmeyen çağrı reddedilir') FROM t.v;
RESET ROLE;
UPDATE t.v SET o = :'oid', ob = :'obid';
SELECT t.ok((SELECT COUNT(*) FROM service_calls) = 1, 'aynı çağrı iki kez eklenmez');
SELECT t.ok((SELECT stock FROM products WHERE name = 'Kek') = 2, 'stok düşer');
SELECT t.ok((SELECT special_instructions FROM order_items WHERE order_id = :'oid' AND quantity = 2) = 'şekersiz', 'ürün notu saklanır');

-- Üyeliği olmayan hesap ---------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT t.login('00000000-0000-4000-8000-000000000004');
SELECT t.ok((SELECT COUNT(*) FROM orders) + (SELECT COUNT(*) FROM branches) + (SELECT COUNT(*) FROM tables) + (SELECT COUNT(*) FROM coupons) = 0, 'üye olmayan hesap hiçbir kafeyi göremez');
SELECT t.ok((SELECT COUNT(*) FROM profiles) = 1, 'başkasının e-postasını göremez');
SELECT t.denied('UPDATE profiles SET is_platform_admin = true', 'kendini platform yöneticisi yapamaz');
SELECT t.denied('UPDATE profiles SET role = ''super_admin''', 'rolünü değiştiremez');
SELECT t.denied('INSERT INTO branch_memberships (branch_id, profile_id, role) SELECT a, auth.uid(), ''manager'' FROM t.v', 'kendini kafeye ekleyemez');
SELECT t.denied('SELECT create_organization_with_branch(''x'',''x'',''x'',''yabanci@ornek.test'',''x'',1)', 'kafe açamaz');
SELECT t.denied('SELECT close_order(o, ''cash'') FROM t.v', 'başkasının hesabını kapatamaz');
UPDATE profiles SET full_name = 'Yeni Ad';
SELECT t.ok((SELECT full_name FROM profiles) = 'Yeni Ad', 'kendi adını değiştirebilir');

-- Kafe A sahibi -------------------------------------------------------------------
SELECT t.login('00000000-0000-4000-8000-000000000001');
SELECT t.ok((SELECT COUNT(*) FROM orders) = 1 AND (SELECT COUNT(*) FROM orders WHERE branch_id = b) = 0, 'yalnız kendi siparişini görür') FROM t.v;
SELECT t.ok((SELECT COUNT(*) FROM tables) = 2 AND (SELECT COUNT(*) FROM branches) = 1, 'yalnız kendi masalarını görür');
SELECT t.denied('UPDATE orders SET status = ''cancelled'' WHERE id = (SELECT ob FROM t.v)', 'başka kafenin siparişini değiştiremez');
SELECT t.denied('UPDATE products SET price = 1 WHERE id = (SELECT b_urun FROM t.v)', 'başka kafenin fiyatını değiştiremez');
SELECT t.denied('INSERT INTO products (branch_id, name, price) SELECT b, ''x'', 1 FROM t.v', 'başka kafeye ürün ekleyemez');
SELECT t.denied('UPDATE orders SET final_amount = 0', 'tutarı elle değiştiremez');
SELECT t.denied('UPDATE orders SET table_id = (SELECT tb_id FROM t.v)', 'siparişi başka kafenin masasına taşıyamaz');
SELECT t.denied('UPDATE branches SET is_paid = false', 'ödeme alanını değiştiremez');
SELECT t.denied('SELECT close_order(ob, ''cash'') FROM t.v', 'başka kafenin hesabını kapatamaz');
SELECT t.denied('INSERT INTO storage.objects (bucket_id, name) SELECT ''product-images'', b || ''/x.png'' FROM t.v', 'başka kafenin klasörüne dosya koyamaz');
INSERT INTO storage.objects (bucket_id, name) SELECT 'product-images', a || '/x.png' FROM t.v;
UPDATE branches SET name = 'Kafe A Yeni';
SELECT t.ok((SELECT name FROM branches) = 'Kafe A Yeni', 'kendi kafesinin adını değiştirir');

-- Garson -----------------------------------------------------------------------------
SELECT t.login('00000000-0000-4000-8000-000000000003');
SELECT t.denied('UPDATE branches SET name = ''x''', 'garson kafe ayarını değiştiremez');
SELECT t.denied('INSERT INTO tables (branch_id, table_number) SELECT a, ''99'' FROM t.v', 'garson masa ekleyemez');
UPDATE service_calls SET status = 'completed';
SELECT t.ok((SELECT status FROM service_calls) = 'completed', 'garson çağrıyı kapatır');
SELECT set_order_item_quantity((SELECT id FROM order_items WHERE order_id = o AND product_id = kahve), 1) FROM t.v;
-- 150 ara toplam, 50 TL indirim, %10 KDV
SELECT t.ok((SELECT final_amount FROM orders WHERE id = o) = 110, 'kalem azalınca toplam yeniden hesaplanır') FROM t.v;
SELECT close_order(o, 'cash') FROM t.v;
SELECT t.ok((SELECT total_revenue FROM monthly_revenue) = 110 AND (SELECT payment_status FROM orders) = 'paid', 'hesap kapanır, ciro işlenir');
SELECT t.denied('SELECT close_order(o, ''cash'') FROM t.v', 'aynı hesap iki kez kapatılamaz');
SELECT t.denied('UPDATE orders SET status = ''pending''', 'kapanmış sipariş yeniden açılamaz');
RESET ROLE;

SET LOCAL ROLE anon;
SELECT t.ok(submit_review(:'oid', 5, 'Güzel')->>'success' = 'true' AND submit_review(:'oid', 1, 'tekrar')->>'success' = 'true', 'puan verilir');
RESET ROLE;
SELECT t.ok((SELECT COUNT(*) FROM reviews) = 1 AND (SELECT rating FROM reviews) = 5, 'sipariş başına tek puan');

SELECT t.login('');
-- İptal stoğu geri verir; kapalı kafe sipariş almaz; masa başına sınır
UPDATE orders SET status = 'cancelled' WHERE id = :'obid';
SET LOCAL ROLE anon;
SELECT place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kek, 'quantity', 2)))->>'order_id' AS o2 FROM t.v \gset
RESET ROLE;
SELECT t.ok((SELECT stock FROM products WHERE name = 'Kek') = 0, 'stok sıfırlanır');
UPDATE orders SET status = 'cancelled' WHERE id = :'o2';
SELECT t.ok((SELECT stock FROM products WHERE name = 'Kek') = 2, 'iptal edilen siparişin stoğu geri döner');
SET LOCAL ROLE anon;
SELECT place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kahve, 'quantity', 1))) FROM t.v, generate_series(1, 8);
SELECT t.ok(place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kahve, 'quantity', 1)))->>'error' = 'too_many_orders', 'masa başına sipariş sınırı') FROM t.v;
RESET ROLE;
SELECT t.ok((SELECT COUNT(DISTINCT order_number) = COUNT(*) FROM orders), 'sipariş numaraları tekrar etmez');
UPDATE branches SET settings = '{"is_ordering_active": false}' WHERE slug = 'kafe-a';
SET LOCAL ROLE anon;
SELECT t.ok(place_order(ta, jsonb_build_array(jsonb_build_object('product_id', kahve, 'quantity', 1)))->>'error' = 'ordering_closed', 'siparişe kapalı kafe sipariş almaz') FROM t.v;
RESET ROLE;
SELECT t.login('');
UPDATE branches SET is_active = false WHERE slug = 'kafe-a';
SET LOCAL ROLE anon;
SELECT t.ok(get_public_menu(ta)->>'error' = 'inactive', 'kapalı kafenin menüsü açılmaz') FROM t.v;
RESET ROLE;
ROLLBACK;
