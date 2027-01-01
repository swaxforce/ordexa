#!/usr/bin/env bash
# Migration'ları PostgreSQL'e kurar ve erişim testlerini çalıştırır: bir kez boş
# veritabanına, bir kez de ilk sürümün tabloları duran veritabanına.
# Gerçek Supabase projesine bağlanmaz. PGHOST / PGPORT / PGUSER ile hedef seçilir.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${ORDEXA_TEST_DB:-ordexa_test}"
run() { psql -q -X -v ON_ERROR_STOP=1 -d "$DB" "$@"; }

for start in bos eski; do
  echo "== başlangıç: $start"
  psql -q -d postgres -c "DROP DATABASE IF EXISTS \"$DB\"" -c "CREATE DATABASE \"$DB\""
  run -f tests/00_supabase_stub.sql
  if [ "$start" = eski ]; then run -f tests/05_legacy_schema.sql; fi
  for f in migrations/*.sql; do echo "kuruluyor: $f"; run -1 -f "$f"; done
  # Taşıma ve güvenlik migration'ları ikinci kez de sorunsuz çalışmalı
  run -1 -f migrations/20260717000000_archive_legacy_schema.sql
  run -1 -f migrations/20270101000000_security_and_ordering.sql
  run -f tests/10_security_test.sql
  if [ "$start" = eski ]; then run -f tests/20_legacy_archive_test.sql; fi
done
echo "Veritabanı testleri geçti"
