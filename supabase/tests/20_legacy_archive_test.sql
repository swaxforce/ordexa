-- Eski tablolar silinmeden taşınmış ve dışarıya kapanmış olmalı.
DO $$ BEGIN
    ASSERT (SELECT count(*) FROM ordexa_eski.cafes) = 1, 'eski kafe kaydı kayboldu';
    ASSERT to_regclass('public.cafes') IS NULL, 'eski tablo hâlâ açık şemada';
    ASSERT NOT has_schema_privilege('anon', 'ordexa_eski', 'usage'), 'anon eski şemayı görüyor';
    ASSERT NOT has_schema_privilege('authenticated', 'ordexa_eski', 'usage'), 'giriş yapan eski şemayı görüyor';
    ASSERT NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE schemaname = 'ordexa_eski'), 'eski tablo canlı yayında kaldı';
END $$;
