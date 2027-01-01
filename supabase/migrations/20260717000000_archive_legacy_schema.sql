-- İlk sürümün ("cafes") tablolarını silmeden ordexa_eski şemasına taşır.
-- Yeni tablolar aynı adları kullandığı için baseline'dan önce çalışmalıdır.
-- Eski tablo yoksa hiçbir şey yapmaz. Yeni şemaya dışarıdan erişim yoktur.
DO $$
DECLARE
    v_table TEXT;
    v_function REGPROCEDURE;
BEGIN
    IF to_regclass('public.cafes') IS NULL THEN RETURN; END IF;

    CREATE SCHEMA ordexa_eski;

    FOR v_table IN
        SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY (ARRAY[
            'cafes', 'profiles', 'tables', 'categories', 'products', 'product_options', 'orders', 'order_items',
            'order_history', 'monthly_revenue', 'service_calls', 'campaigns', 'coupons', 'reviews', 'notifications'])
    LOOP
        IF EXISTS (SELECT 1 FROM pg_publication_tables
                   WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_table) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', v_table);
        END IF;
        EXECUTE format('ALTER TABLE public.%I SET SCHEMA ordexa_eski', v_table);
    END LOOP;

    -- handle_new_user ve update_updated_at_column'u baseline yeniler, yerlerinde kalırlar.
    FOR v_function IN
        SELECT oid::regprocedure FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace AND proname IN ('create_cafe_and_link_profile', 'generate_order_number')
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET SCHEMA ordexa_eski', v_function);
    END LOOP;

    REVOKE ALL ON SCHEMA ordexa_eski FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON ALL TABLES IN SCHEMA ordexa_eski FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ordexa_eski FROM PUBLIC, anon, authenticated;
END $$;
