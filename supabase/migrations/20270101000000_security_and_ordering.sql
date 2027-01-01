-- Ordexa: erişim kurallarını kapatma ve sipariş akışını veritabanına taşıma.
--
-- Önceki durum:
--   * orders / order_items / service_calls herkese açıktı: girişsiz biri bütün
--     kafelerin siparişlerini, müşteri adı ve telefonuyla okuyabiliyordu.
--   * Giriş yapan herkes kendi profilinde is_platform_admin alanını açabiliyordu.
--   * Üyelik tablolarında okuma kuralı olmadığı için personel kuralları hiç
--     eşleşmiyor, kafe personeli kendi verisini göremiyordu.
--
-- Yeni durum: müşteri (anon) hiçbir tabloya dokunamaz, yalnız aşağıdaki
-- fonksiyonları çağırır. Personel yalnız yetkili olduğu şubeyi görür.
--
-- Bu dosya birden fazla kez çalıştırılabilir.

-- ============================================
-- 1. EKSİK SÜTUNLAR
-- ============================================
ALTER TABLE tables    ADD COLUMN IF NOT EXISTS is_occupied BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS icon VARCHAR(50) DEFAULT '🎉';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS discount_price DECIMAL(10, 2);
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE coupons   ADD COLUMN IF NOT EXISTS discount_type VARCHAR(20) NOT NULL DEFAULT 'fixed';
ALTER TABLE coupons   ADD COLUMN IF NOT EXISTS max_discount_amount DECIMAL(10, 2);
ALTER TABLE reviews   ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE SET NULL;
ALTER TABLE orders    ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(50);
ALTER TABLE orders    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE;

-- Stok girilmemiş ürün "takip edilmiyor" demektir; 0 ise "tükendi".
ALTER TABLE products ALTER COLUMN stock DROP DEFAULT;

-- Silinen masanın numarası yeniden kullanılabilsin
ALTER TABLE tables DROP CONSTRAINT IF EXISTS tables_branch_id_table_number_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_tables_branch_number ON tables(branch_id, table_number) WHERE archived_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_order ON reviews(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_branch_created ON orders(branch_id, created_at DESC);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupons_discount_type_check') THEN
        ALTER TABLE coupons ADD CONSTRAINT coupons_discount_type_check
            CHECK (discount_type IN ('fixed', 'percentage')
                   AND discount_amount >= 0
                   AND (discount_type = 'fixed' OR discount_amount <= 100)) NOT VALID;
    END IF;
END $$;

-- ============================================
-- 2. YETKİ YARDIMCILARI
-- SECURITY DEFINER: kuralların içinden üyelik tablolarını RLS'e takılmadan okur.
-- ============================================
CREATE OR REPLACE FUNCTION is_platform_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT EXISTS (
        SELECT 1 FROM profiles
        WHERE id = auth.uid() AND is_platform_admin AND is_active
    );
$$;

-- Şubede çalışan, işletme sahibi ya da platform yöneticisi
CREATE OR REPLACE FUNCTION has_branch_access(p_branch_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT is_platform_admin() OR (
        EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_active)
        AND (
            EXISTS (SELECT 1 FROM branch_memberships
                    WHERE branch_id = p_branch_id AND profile_id = auth.uid())
            OR EXISTS (SELECT 1 FROM branches b
                       JOIN organization_memberships om ON om.organization_id = b.organization_id
                       WHERE b.id = p_branch_id AND om.profile_id = auth.uid())
        )
    );
$$;

-- Şube müdürü, işletme sahibi ya da platform yöneticisi
CREATE OR REPLACE FUNCTION can_manage_branch(p_branch_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT is_platform_admin() OR (
        EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_active)
        AND (
            EXISTS (SELECT 1 FROM branch_memberships
                    WHERE branch_id = p_branch_id AND profile_id = auth.uid() AND role = 'manager')
            OR EXISTS (SELECT 1 FROM branches b
                       JOIN organization_memberships om ON om.organization_id = b.organization_id
                       WHERE b.id = p_branch_id AND om.profile_id = auth.uid())
        )
    );
$$;

-- ============================================
-- 3. ERİŞİM KURALLARI (RLS)
-- Eski kuralların hepsi silinir; panelden elle açılmış olanlar da kalmaz.
-- ============================================
DO $$
DECLARE
    v_tables TEXT[] := ARRAY[
        'organizations', 'branches', 'profiles', 'organization_memberships', 'branch_memberships',
        'tables', 'categories', 'products', 'orders', 'order_items', 'order_history',
        'monthly_revenue', 'service_calls', 'campaigns', 'coupons', 'reviews', 'notifications',
        'stations', 'payments', 'stock_items', 'stock_movements', 'platform_audit_logs'];
    v_table TEXT;
    v_policy RECORD;
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        FOR v_policy IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = v_table LOOP
            EXECUTE format('DROP POLICY %I ON public.%I', v_policy.policyname, v_table);
        END LOOP;
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
        -- Girişsiz kullanıcı tablolara hiç erişemez, yalnız fonksiyon çağırır.
        EXECUTE format('REVOKE ALL ON public.%I FROM anon', v_table);
    END LOOP;
END $$;

-- Profil: herkes yalnız kendini görür, yalnız adını ve resmini değiştirir.
-- role / is_active / is_platform_admin sütunlarına istemciden yazılamaz.
REVOKE INSERT, UPDATE, DELETE ON profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url) ON profiles TO authenticated;
CREATE POLICY profiles_select ON profiles FOR SELECT TO authenticated
    USING (id = auth.uid() OR is_platform_admin());
CREATE POLICY profiles_update ON profiles FOR UPDATE TO authenticated
    USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY organizations_select ON organizations FOR SELECT TO authenticated
    USING (is_platform_admin() OR EXISTS (
        SELECT 1 FROM organization_memberships om WHERE om.organization_id = organizations.id AND om.profile_id = auth.uid()));
CREATE POLICY organizations_admin ON organizations FOR ALL TO authenticated
    USING (is_platform_admin()) WITH CHECK (is_platform_admin());

CREATE POLICY org_memberships_select ON organization_memberships FOR SELECT TO authenticated
    USING (profile_id = auth.uid() OR is_platform_admin());
CREATE POLICY org_memberships_admin ON organization_memberships FOR ALL TO authenticated
    USING (is_platform_admin()) WITH CHECK (is_platform_admin());

CREATE POLICY branch_memberships_select ON branch_memberships FOR SELECT TO authenticated
    USING (profile_id = auth.uid() OR is_platform_admin());
CREATE POLICY branch_memberships_admin ON branch_memberships FOR ALL TO authenticated
    USING (is_platform_admin()) WITH CHECK (is_platform_admin());

CREATE POLICY branches_select ON branches FOR SELECT TO authenticated USING (has_branch_access(id));
CREATE POLICY branches_update ON branches FOR UPDATE TO authenticated
    USING (can_manage_branch(id)) WITH CHECK (can_manage_branch(id));
CREATE POLICY branches_admin ON branches FOR ALL TO authenticated
    USING (is_platform_admin()) WITH CHECK (is_platform_admin());

CREATE POLICY tables_select ON tables FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY tables_manage ON tables FOR ALL TO authenticated
    USING (can_manage_branch(branch_id)) WITH CHECK (can_manage_branch(branch_id));

CREATE POLICY categories_staff ON categories FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));
CREATE POLICY products_staff ON products FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));
CREATE POLICY campaigns_staff ON campaigns FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));
CREATE POLICY coupons_staff ON coupons FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));

-- Sipariş yalnız place_order ile oluşur. Personel okur ve durumunu günceller.
-- Tutarlar istemciden değiştirilemez.
REVOKE INSERT, UPDATE, DELETE ON orders, order_items FROM authenticated;
GRANT UPDATE (status, table_id, deleted_at, updated_at) ON orders TO authenticated;
GRANT UPDATE (status, updated_at) ON order_items TO authenticated;
CREATE POLICY orders_select ON orders FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY orders_update ON orders FOR UPDATE TO authenticated
    USING (has_branch_access(branch_id))
    WITH CHECK (has_branch_access(branch_id) AND (
        table_id IS NULL OR EXISTS (
            SELECT 1 FROM tables t WHERE t.id = orders.table_id AND t.branch_id = orders.branch_id)));
CREATE POLICY order_items_select ON order_items FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY order_items_update ON order_items FOR UPDATE TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));

REVOKE INSERT, DELETE ON service_calls FROM authenticated;
CREATE POLICY service_calls_select ON service_calls FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY service_calls_update ON service_calls FOR UPDATE TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));

-- Yalnız okunan tablolar
CREATE POLICY order_history_select   ON order_history   FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY monthly_revenue_select ON monthly_revenue FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY reviews_select         ON reviews         FOR SELECT TO authenticated USING (has_branch_access(branch_id));

CREATE POLICY notifications_select ON notifications FOR SELECT TO authenticated USING (has_branch_access(branch_id));
CREATE POLICY notifications_update ON notifications FOR UPDATE TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));

CREATE POLICY stations_staff ON stations FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));
CREATE POLICY payments_staff ON payments FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));
CREATE POLICY stock_items_staff ON stock_items FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));
CREATE POLICY stock_movements_staff ON stock_movements FOR ALL TO authenticated
    USING (has_branch_access(branch_id)) WITH CHECK (has_branch_access(branch_id));

CREATE POLICY audit_logs_select ON platform_audit_logs FOR SELECT TO authenticated USING (is_platform_admin());

-- Kafe yöneticisi kendi şubesinin aktiflik, ödeme, adres ve işletme bağını değiştiremez.
CREATE OR REPLACE FUNCTION protect_branch_platform_fields()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    IF auth.uid() IS NOT NULL AND NOT is_platform_admin() AND (
        NEW.is_active IS DISTINCT FROM OLD.is_active
        OR NEW.is_paid IS DISTINCT FROM OLD.is_paid
        OR NEW.slug IS DISTINCT FROM OLD.slug
        OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    ) THEN
        RAISE EXCEPTION 'Bu alanları yalnız platform yöneticisi değiştirebilir' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_branch_platform_fields ON branches;
CREATE TRIGGER protect_branch_platform_fields BEFORE UPDATE ON branches
    FOR EACH ROW EXECUTE FUNCTION protect_branch_platform_fields();

-- İptal edilen siparişin stoğu geri döner; kapanış zamanı kaydedilir.
CREATE OR REPLACE FUNCTION handle_order_status_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF OLD.status IN ('completed', 'cancelled') THEN
        RAISE EXCEPTION 'Kapanmış siparişin durumu değiştirilemez';
    END IF;
    IF NEW.status IN ('completed', 'cancelled') THEN
        NEW.completed_at := NOW();
    END IF;
    IF NEW.status = 'cancelled' THEN
        UPDATE products p SET stock = p.stock + i.quantity
        FROM (SELECT product_id, SUM(quantity)::INTEGER AS quantity FROM order_items
              WHERE order_id = NEW.id GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS handle_order_status_change ON orders;
CREATE TRIGGER handle_order_status_change BEFORE UPDATE OF status ON orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION handle_order_status_change();

ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_temp;

-- ============================================
-- 4. MÜŞTERİ FONKSİYONLARI (girişsiz çağrılır)
-- Masanın gizli public_token değeri anahtardır.
-- ============================================
DROP FUNCTION IF EXISTS create_order_with_validation(UUID, JSONB, VARCHAR, VARCHAR, TEXT, BOOLEAN);
-- Tek çağrıyla bütün veritabanını silen fonksiyon uzaktan çağrılabilir durumda kalmasın.
DROP FUNCTION IF EXISTS clean_database_completely();

-- Ayarlardan müşteriye gereken anahtarlar
CREATE OR REPLACE FUNCTION public_branch_settings(p_settings JSONB)
RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
    SELECT jsonb_build_object(
        'ordering', COALESCE((p_settings->>'is_ordering_active')::BOOLEAN, true)
                AND COALESCE((p_settings->>'enableOnlineOrders')::BOOLEAN, true),
        'waiter_call', COALESCE((p_settings->>'is_waiter_call_active')::BOOLEAN, true),
        'bill_request', COALESCE((p_settings->>'is_bill_request_active')::BOOLEAN, true),
        'bill_request_type', COALESCE(p_settings->>'bill_request_type', 'both'),
        'feedback', COALESCE((p_settings->>'is_feedback_active')::BOOLEAN, true),
        'show_images', COALESCE((p_settings->>'show_product_images')::BOOLEAN, true),
        'theme', COALESCE(p_settings->>'theme', 'orange'),
        'welcome_message', COALESCE(p_settings->>'welcomeMessage', ''));
$$;

-- Token ile menü + sipariş; yalnız kafe adresiyle (eski QR'lar) sadece menü.
CREATE OR REPLACE FUNCTION get_public_menu(p_table_token UUID DEFAULT NULL, p_branch_slug TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_table tables%ROWTYPE;
    v_branch branches%ROWTYPE;
BEGIN
    IF p_table_token IS NOT NULL THEN
        SELECT * INTO v_table FROM tables
        WHERE public_token = p_table_token AND is_active AND archived_at IS NULL;
        IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
        SELECT * INTO v_branch FROM branches WHERE id = v_table.branch_id;
    ELSE
        SELECT * INTO v_branch FROM branches WHERE slug = p_branch_slug;
    END IF;

    IF v_branch.id IS NULL THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF NOT (v_branch.is_active AND v_branch.is_paid) THEN RETURN jsonb_build_object('error', 'inactive'); END IF;

    RETURN jsonb_build_object(
        'branch', jsonb_build_object(
            'name', v_branch.name, 'slug', v_branch.slug, 'description', v_branch.description,
            'logo_url', v_branch.logo_url, 'tax_rate', v_branch.tax_rate, 'show_tax', v_branch.show_tax),
        'settings', public_branch_settings(v_branch.settings),
        'table', CASE WHEN v_table.id IS NULL THEN NULL ELSE
            jsonb_build_object('number', v_table.table_number, 'name', v_table.name) END,
        'categories', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.sort_order, c.name)
            FROM categories c WHERE c.branch_id = v_branch.id), '[]'),
        'products', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'id', p.id, 'name', p.name, 'description', p.description, 'price', p.price,
                'image_url', p.image_url, 'icon', p.icon, 'category_id', p.category_id,
                'is_featured', p.is_featured,
                'is_available', p.is_available AND (p.stock IS NULL OR p.stock > 0)
            ) ORDER BY p.sort_order, p.name)
            FROM products p WHERE p.branch_id = v_branch.id), '[]'),
        'campaigns', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'id', k.id, 'title', k.title, 'description', k.description,
                'image_url', k.image_url, 'icon', k.icon) ORDER BY k.sort_order, k.created_at DESC)
            FROM campaigns k WHERE k.branch_id = v_branch.id AND k.is_active), '[]'));
END $$;

-- İç kullanım: kupon indirimi. Geçersizse NULL döner.
CREATE OR REPLACE FUNCTION coupon_discount(p_branch_id UUID, p_code TEXT, p_subtotal DECIMAL)
RETURNS DECIMAL LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT LEAST(p_subtotal, CASE
        WHEN c.discount_type = 'percentage' THEN
            LEAST(ROUND(p_subtotal * c.discount_amount / 100, 2), COALESCE(NULLIF(c.max_discount_amount, 0), p_subtotal))
        ELSE c.discount_amount END)
    FROM coupons c
    WHERE c.branch_id = p_branch_id AND c.code = UPPER(TRIM(p_code)) AND c.is_active
      AND (c.expiry_date IS NULL OR c.expiry_date > NOW())
      AND (COALESCE(c.max_usages, 0) = 0 OR COALESCE(c.usages_count, 0) < c.max_usages)
      AND p_subtotal >= COALESCE(c.min_order_amount, 0);
$$;

CREATE OR REPLACE FUNCTION check_coupon(p_table_token UUID, p_code TEXT, p_subtotal DECIMAL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_discount DECIMAL;
BEGIN
    SELECT coupon_discount(t.branch_id, p_code, GREATEST(p_subtotal, 0)) INTO v_discount
    FROM tables t WHERE t.public_token = p_table_token AND t.is_active AND t.archived_at IS NULL;
    IF v_discount IS NULL THEN RETURN jsonb_build_object('error', 'invalid_coupon'); END IF;
    RETURN jsonb_build_object('discount', v_discount);
END $$;

-- Fiyat, kafe ve masa istemciden alınmaz; hepsi token'dan ve veritabanından gelir.
CREATE OR REPLACE FUNCTION place_order(
    p_table_token UUID,
    p_items JSONB,                       -- [{"product_id": uuid, "quantity": 1..50, "note": text}]
    p_special_requests TEXT DEFAULT NULL,
    p_coupon_code TEXT DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_table tables%ROWTYPE;
    v_branch branches%ROWTYPE;
    v_line RECORD;
    v_product products%ROWTYPE;
    v_subtotal DECIMAL(10, 2) := 0;
    v_discount DECIMAL(10, 2) := 0;
    v_tax DECIMAL(10, 2) := 0;
    v_code TEXT := NULLIF(UPPER(TRIM(p_coupon_code)), '');
    v_order_id UUID := gen_random_uuid();
    v_number TEXT;
BEGIN
    SELECT * INTO v_table FROM tables
    WHERE public_token = p_table_token AND is_active AND archived_at IS NULL;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'invalid_table'); END IF;

    SELECT * INTO v_branch FROM branches WHERE id = v_table.branch_id;
    IF NOT (v_branch.is_active AND v_branch.is_paid)
       OR NOT (public_branch_settings(v_branch.settings)->>'ordering')::BOOLEAN THEN
        RETURN jsonb_build_object('error', 'ordering_closed');
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array'
       OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 50
       OR EXISTS (
           SELECT 1 FROM jsonb_array_elements(p_items) i
           WHERE COALESCE(i->>'product_id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
              OR COALESCE(i->>'quantity', '') !~ '^[0-9]{1,2}$'
              OR (i->>'quantity')::INTEGER NOT BETWEEN 1 AND 50) THEN
        RETURN jsonb_build_object('error', 'invalid_items');
    END IF;

    -- Aynı kafenin siparişleri sıraya girer: numara çakışmaz, stok iki kez satılmaz.
    PERFORM pg_advisory_xact_lock(hashtext('ordexa-order-' || v_branch.id::TEXT));

    -- Sahte sipariş yağmuruna karşı masa başına sınır
    IF (SELECT COUNT(*) FROM orders WHERE table_id = v_table.id AND created_at > NOW() - INTERVAL '10 minutes') >= 10 THEN
        RETURN jsonb_build_object('error', 'too_many_orders');
    END IF;

    -- Önce hepsini doğrula
    FOR v_line IN
        SELECT (i->>'product_id')::UUID AS product_id, SUM((i->>'quantity')::INTEGER)::INTEGER AS quantity
        FROM jsonb_array_elements(p_items) i GROUP BY 1 ORDER BY 1
    LOOP
        SELECT * INTO v_product FROM products
        WHERE id = v_line.product_id AND branch_id = v_branch.id FOR UPDATE;
        IF NOT FOUND THEN RETURN jsonb_build_object('error', 'invalid_items'); END IF;
        IF NOT v_product.is_available OR v_product.stock < v_line.quantity THEN
            RETURN jsonb_build_object('error', 'out_of_stock', 'product', v_product.name);
        END IF;
        v_subtotal := v_subtotal + v_product.price * v_line.quantity;
    END LOOP;

    IF v_code IS NOT NULL THEN
        v_discount := coupon_discount(v_branch.id, v_code, v_subtotal);
        IF v_discount IS NULL THEN RETURN jsonb_build_object('error', 'invalid_coupon'); END IF;
        UPDATE coupons SET usages_count = COALESCE(usages_count, 0) + 1
        WHERE branch_id = v_branch.id AND code = v_code;
    END IF;

    IF v_branch.show_tax THEN
        v_tax := ROUND((v_subtotal - v_discount) * COALESCE(v_branch.tax_rate, 0) / 100, 2);
    END IF;

    SELECT 'ORD-' || UPPER(SUBSTRING(v_branch.id::TEXT, 1, 8)) || '-' || LPAD((COUNT(*) + 1)::TEXT, 4, '0')
    INTO v_number FROM orders WHERE branch_id = v_branch.id;

    INSERT INTO orders (id, branch_id, table_id, order_number, total_amount, discount_amount, tax_amount,
                        final_amount, coupon_code, special_requests)
    VALUES (v_order_id, v_branch.id, v_table.id, v_number, v_subtotal, v_discount, v_tax,
            v_subtotal - v_discount + v_tax, v_code, NULLIF(LEFT(TRIM(p_special_requests), 500), ''));

    INSERT INTO order_items (branch_id, order_id, product_id, quantity, unit_price, total_price,
                             special_instructions, product_department)
    SELECT v_branch.id, v_order_id, p.id, (i->>'quantity')::INTEGER, p.price,
           p.price * (i->>'quantity')::INTEGER, NULLIF(LEFT(TRIM(i->>'note'), 200), ''),
           COALESCE(p.department, 'kitchen')
    FROM jsonb_array_elements(p_items) i JOIN products p ON p.id = (i->>'product_id')::UUID;

    UPDATE products p SET stock = p.stock - i.quantity
    FROM (SELECT product_id, SUM(quantity)::INTEGER AS quantity FROM order_items
          WHERE order_id = v_order_id GROUP BY product_id) i
    WHERE p.id = i.product_id AND p.stock IS NOT NULL;

    RETURN jsonb_build_object('order_id', v_order_id, 'order_number', v_number);
END $$;

-- Sipariş kimliği tahmin edilemez bir UUID'dir; yine de kişisel veri dönmez.
CREATE OR REPLACE FUNCTION get_order_status(p_order_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT jsonb_build_object(
        'order_number', o.order_number, 'status', o.status,
        'total_amount', o.total_amount, 'discount_amount', o.discount_amount,
        'tax_amount', o.tax_amount, 'final_amount', o.final_amount, 'created_at', o.created_at,
        'feedback', (public_branch_settings(b.settings)->>'feedback')::BOOLEAN,
        'reviewed', EXISTS (SELECT 1 FROM reviews r WHERE r.order_id = o.id),
        'items', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('name', COALESCE(p.name, 'Ürün'),
                'quantity', i.quantity, 'total_price', i.total_price) ORDER BY i.created_at, p.name)
            FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id), '[]'))
    FROM orders o JOIN branches b ON b.id = o.branch_id
    WHERE o.id = p_order_id AND o.deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION request_service(p_table_token UUID, p_type TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_table tables%ROWTYPE;
    v_settings JSONB;
BEGIN
    SELECT * INTO v_table FROM tables
    WHERE public_token = p_table_token AND is_active AND archived_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'invalid_table'); END IF;

    SELECT public_branch_settings(settings) INTO v_settings FROM branches
    WHERE id = v_table.branch_id AND is_active AND is_paid;

    IF v_settings IS NULL OR NOT COALESCE(CASE p_type
        WHEN 'waiter' THEN (v_settings->>'waiter_call')::BOOLEAN
        WHEN 'bill_cash' THEN (v_settings->>'bill_request')::BOOLEAN AND v_settings->>'bill_request_type' <> 'card'
        WHEN 'bill_card' THEN (v_settings->>'bill_request')::BOOLEAN AND v_settings->>'bill_request_type' <> 'cash'
    END, false) THEN
        RETURN jsonb_build_object('error', 'service_closed');
    END IF;

    -- Aynı masadan aynı çağrı zaten bekliyorsa ikinci kez ekleme
    IF NOT EXISTS (SELECT 1 FROM service_calls WHERE table_id = v_table.id AND type = p_type
                   AND status IN ('pending', 'active')) THEN
        INSERT INTO service_calls (branch_id, table_id, type) VALUES (v_table.branch_id, v_table.id, p_type);
    END IF;
    RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION submit_review(p_order_id UUID, p_rating INTEGER, p_comment TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_branch_id UUID;
BEGIN
    IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN RETURN jsonb_build_object('error', 'invalid_rating'); END IF;
    SELECT branch_id INTO v_branch_id FROM orders
    WHERE id = p_order_id AND status IN ('served', 'completed') AND deleted_at IS NULL;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_allowed'); END IF;
    INSERT INTO reviews (branch_id, order_id, rating, comment)
    VALUES (v_branch_id, p_order_id, p_rating, NULLIF(LEFT(TRIM(p_comment), 1000), ''))
    ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object('success', true);
END $$;

-- ============================================
-- 5. PERSONEL FONKSİYONLARI
-- ============================================
-- Hesabı kapatır ve aylık ciroya tek işlemde ekler.
CREATE OR REPLACE FUNCTION close_order(p_order_id UUID, p_payment_method TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_order orders%ROWTYPE;
    v_now TIMESTAMP := NOW() AT TIME ZONE 'Europe/Istanbul';
BEGIN
    SELECT * INTO v_order FROM orders WHERE id = p_order_id AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND OR NOT has_branch_access(v_order.branch_id) THEN
        RAISE EXCEPTION 'Sipariş bulunamadı' USING ERRCODE = '42501';
    END IF;
    IF v_order.status IN ('completed', 'cancelled') THEN RAISE EXCEPTION 'Sipariş zaten kapalı'; END IF;
    IF p_payment_method IS NULL OR p_payment_method NOT IN ('cash', 'card') THEN
        RAISE EXCEPTION 'Geçersiz ödeme yöntemi';
    END IF;

    UPDATE orders SET status = 'completed', payment_status = 'paid', payment_method = p_payment_method
    WHERE id = p_order_id;

    INSERT INTO monthly_revenue AS m (branch_id, year, month, total_revenue, total_orders, average_order_value)
    VALUES (v_order.branch_id, EXTRACT(YEAR FROM v_now), EXTRACT(MONTH FROM v_now),
            v_order.final_amount, 1, v_order.final_amount)
    ON CONFLICT (branch_id, year, month) DO UPDATE SET
        total_revenue = m.total_revenue + EXCLUDED.total_revenue,
        total_orders = m.total_orders + 1,
        average_order_value = ROUND((m.total_revenue + EXCLUDED.total_revenue) / (m.total_orders + 1), 2);
    RETURN jsonb_build_object('success', true);
END $$;

-- Kalem adedini değiştirir (0 = çıkar), sipariş tutarını ve stoğu buna göre düzeltir.
CREATE OR REPLACE FUNCTION set_order_item_quantity(p_item_id UUID, p_quantity INTEGER)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_item order_items%ROWTYPE;
    v_order orders%ROWTYPE;
    v_subtotal DECIMAL(10, 2);
    v_discount DECIMAL(10, 2);
    v_tax DECIMAL(10, 2);
BEGIN
    SELECT * INTO v_item FROM order_items WHERE id = p_item_id;
    IF NOT FOUND OR NOT has_branch_access(v_item.branch_id) THEN
        RAISE EXCEPTION 'Sipariş kalemi bulunamadı' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_order FROM orders WHERE id = v_item.order_id FOR UPDATE;
    SELECT * INTO v_item FROM order_items WHERE id = p_item_id FOR UPDATE;
    IF v_order.status IN ('completed', 'cancelled') THEN RAISE EXCEPTION 'Sipariş zaten kapalı'; END IF;
    IF p_quantity IS NULL OR p_quantity NOT BETWEEN 0 AND v_item.quantity THEN
        RAISE EXCEPTION 'Adet yalnız azaltılabilir';
    END IF;

    UPDATE products SET stock = stock + (v_item.quantity - p_quantity)
    WHERE id = v_item.product_id AND stock IS NOT NULL;

    IF p_quantity = 0 THEN
        DELETE FROM order_items WHERE id = p_item_id;
    ELSE
        UPDATE order_items SET quantity = p_quantity, total_price = unit_price * p_quantity WHERE id = p_item_id;
    END IF;

    SELECT COALESCE(SUM(total_price), 0) INTO v_subtotal FROM order_items WHERE order_id = v_order.id;
    v_discount := LEAST(COALESCE(v_order.discount_amount, 0), v_subtotal);
    -- Siparişin kendi vergi oranını koru
    v_tax := CASE WHEN v_order.total_amount - COALESCE(v_order.discount_amount, 0) > 0
        THEN ROUND((v_subtotal - v_discount) * v_order.tax_amount
                   / (v_order.total_amount - COALESCE(v_order.discount_amount, 0)), 2)
        ELSE 0 END;
    UPDATE orders SET total_amount = v_subtotal, discount_amount = v_discount, tax_amount = v_tax,
                      final_amount = v_subtotal - v_discount + v_tax
    WHERE id = v_order.id;

    IF v_subtotal = 0 AND NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = v_order.id) THEN
        UPDATE orders SET status = 'cancelled' WHERE id = v_order.id;
    END IF;
    RETURN jsonb_build_object('success', true);
END $$;

-- Yeni kafe: işletme + şube + yönetici üyeliği + masalar (yalnız platform yöneticisi)
CREATE OR REPLACE FUNCTION create_organization_with_branch(
    p_organization_name VARCHAR(255),
    p_branch_name VARCHAR(255),
    p_branch_slug VARCHAR(255),
    p_owner_email VARCHAR(255),
    p_owner_full_name VARCHAR(255),
    p_table_count INTEGER DEFAULT 10
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_org_id UUID;
    v_branch_id UUID;
    v_profile_id UUID;
BEGIN
    IF NOT is_platform_admin() THEN
        RAISE EXCEPTION 'Yalnız platform yöneticisi kafe ekleyebilir' USING ERRCODE = '42501';
    END IF;
    IF p_branch_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Geçersiz kullanıcı adı'; END IF;
    IF p_table_count NOT BETWEEN 0 AND 200 THEN RAISE EXCEPTION 'Geçersiz masa sayısı'; END IF;

    UPDATE profiles SET full_name = p_owner_full_name, role = 'admin'
    WHERE email = p_owner_email RETURNING id INTO v_profile_id;
    IF v_profile_id IS NULL THEN RAISE EXCEPTION 'Yönetici hesabı bulunamadı'; END IF;

    INSERT INTO organizations (name) VALUES (p_organization_name) RETURNING id INTO v_org_id;
    INSERT INTO branches (organization_id, name, slug) VALUES (v_org_id, p_branch_name, p_branch_slug)
        RETURNING id INTO v_branch_id;
    INSERT INTO organization_memberships (organization_id, profile_id, role) VALUES (v_org_id, v_profile_id, 'owner');
    INSERT INTO branch_memberships (branch_id, profile_id, role) VALUES (v_branch_id, v_profile_id, 'manager');
    INSERT INTO tables (branch_id, organization_id, table_number, name)
        SELECT v_branch_id, v_org_id, n::TEXT, 'Masa ' || n FROM generate_series(1, p_table_count) n;
    INSERT INTO platform_audit_logs (actor_id, action, target_type, target_id, details)
    VALUES (auth.uid(), 'create_organization_with_branch', 'branch', v_branch_id,
            jsonb_build_object('slug', p_branch_slug, 'table_count', p_table_count));

    RETURN jsonb_build_object('success', true, 'organization_id', v_org_id, 'branch_id', v_branch_id);
END $$;

-- ============================================
-- 6. FONKSİYON İZİNLERİ
-- PostgreSQL yeni fonksiyonu herkese açar; önce kapat, sonra gerekeni aç.
-- ============================================
REVOKE ALL ON FUNCTION
    is_platform_admin(), has_branch_access(UUID), can_manage_branch(UUID),
    protect_branch_platform_fields(), handle_order_status_change(), handle_new_user(),
    public_branch_settings(JSONB), coupon_discount(UUID, TEXT, DECIMAL),
    get_public_menu(UUID, TEXT), check_coupon(UUID, TEXT, DECIMAL), place_order(UUID, JSONB, TEXT, TEXT),
    get_order_status(UUID), request_service(UUID, TEXT), submit_review(UUID, INTEGER, TEXT),
    close_order(UUID, TEXT), set_order_item_quantity(UUID, INTEGER),
    create_organization_with_branch(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, INTEGER)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION is_platform_admin(), has_branch_access(UUID), can_manage_branch(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION
    get_public_menu(UUID, TEXT), check_coupon(UUID, TEXT, DECIMAL), place_order(UUID, JSONB, TEXT, TEXT),
    get_order_status(UUID), request_service(UUID, TEXT), submit_review(UUID, INTEGER, TEXT)
TO anon, authenticated;
GRANT EXECUTE ON FUNCTION
    close_order(UUID, TEXT), set_order_item_quantity(UUID, INTEGER),
    create_organization_with_branch(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, INTEGER)
TO authenticated;

-- ============================================
-- 7. ÜRÜN GÖRSELLERİ (Storage)
-- Dosya yolu "<şube id>/<dosya>" biçimindedir; personel yalnız kendi klasörüne yazar.
-- ============================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS ordexa_product_images_insert ON storage.objects;
CREATE POLICY ordexa_product_images_insert ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'product-images' AND has_branch_access(
        CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
             THEN ((storage.foldername(name))[1])::UUID END));

-- ============================================
-- 8. ANLIK GÜNCELLEME
-- ============================================
DO $$
DECLARE v_table TEXT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['orders', 'service_calls', 'products'] LOOP
        IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_table) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
        END IF;
    END LOOP;
END $$;
