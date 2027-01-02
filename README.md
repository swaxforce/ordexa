<div align="center">

# ⚡ Ordexa

**Kafe Adisyon • QR Sipariş • Multi-Tenant SaaS**

Modern kafe operasyonlarını müşteri siparişinden mutfak ve yönetim panellerine taşıyan web platformu.

<img src="docs/architecture.svg" alt="Ordexa mimarisi" width="900">

<img src="docs/order-flow.svg" alt="Ordexa order animation" width="900">

</div>

---

## 🧩 Platform

- 🏪 Multi-tenant kafe yapısı
- 📱 QR masa siparişi
- ⚡ Realtime sipariş akışı
- 👨‍🍳 Mutfak + garson panelleri
- 📊 Yönetim ve analytics
- 🪑 Masa / kategori / ürün yönetimi
- 🔐 Supabase RLS
- 🤖 AI entegrasyonlarına uygun yapı
- 🧾 XLSX / raporlama altyapısı

## 🧠 Architecture

```text
Customer / Staff
       ↓
 Next.js App Router
       ↓
 Supabase Auth / API / Realtime
       ↓
 PostgreSQL + Row Level Security
       ↓
 Tenant-isolated data
```

Her işletmenin verisi `branch_id` üzerinden ayrıştırılır. Personel yalnız üyesi olduğu şubeyi görür (RLS). Müşteri tablolara hiç erişemez; masanın gizli QR anahtarını isteyen veritabanı fonksiyonlarını çağırır (`get_public_menu`, `place_order`, `get_order_status`, `request_service`, `submit_review`).

## 🛠️ Tech Stack

Next.js 15 · TypeScript · React · TailwindCSS · Supabase · PostgreSQL · Zod · Radix UI · Framer Motion · Lucide · qrcode.react · XLSX

## 🚀 Kurulum

```bash
git clone https://github.com/swaxforce/ordexa.git
cd ordexa
npm install
cp .env.example .env.local
npm run dev
```

Supabase değerlerini `.env.local` içinde tanımlayın. Gerçek secret/API key değerlerini Git'e göndermeyin.

### Veritabanı

`supabase/migrations` altındaki dosyaları sırayla çalıştırın. İlk platform yöneticisi için Supabase panelinden (Authentication > Users) bir kullanıcı açın, sonra SQL Editor'de:

```sql
update profiles set is_platform_admin = true where email = 'sizin@adresiniz';
```

Bu hesapla `/admin/login` üzerinden girince kafeleri süper panelden ekleyebilirsiniz. Kafeler e-posta yerine kullanıcı adıyla girer.

### Testler

```bash
npm test          # hesaplama ve metin işlevleri
npm run test:db   # yetki kuralları; yerel PostgreSQL ister, canlıya bağlanmaz
```

## 📁 Yapı

```text
ordexa/
├── src/
├── supabase/
├── docs/architecture.svg
├── docs/order-flow.svg
├── public/
├── .env.example
└── README.md
```

## 🔐 Güvenlik

Yetki kuralları her değişiklikte `supabase/tests` ile denenir. Yeni tablo eklerken RLS'i açın, `anon` yetkisini kaldırın ve teste ekleyin. Public repository'ye credential commit edilmemelidir.

## 🚧 Durum

**Aktif geliştirme / MVP**

