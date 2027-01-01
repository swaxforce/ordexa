#!/usr/bin/env bash
# Migration'ları boş bir PostgreSQL veritabanına kurar ve erişim testlerini çalıştırır.
# Gerçek Supabase projesine bağlanmaz. PGHOST / PGPORT / PGUSER ile hedef seçilir.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${ORDEXA_TEST_DB:-ordexa_test}"
psql -q -d postgres -c "DROP DATABASE IF EXISTS \"$DB\"" -c "CREATE DATABASE \"$DB\""
run() { psql -q -X -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
run -f tests/00_supabase_stub.sql
for f in migrations/*.sql; do echo "kuruluyor: $f"; run -1 -f "$f"; done
# Güvenlik migration'ı ikinci kez de sorunsuz çalışmalı
run -1 -f migrations/20270101000000_security_and_ordering.sql
run -f tests/10_security_test.sql
echo "Veritabanı testleri geçti"
