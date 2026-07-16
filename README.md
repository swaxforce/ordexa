# Ordexa - Kafe Adisyon ve QR Sipariş Sistemi

Çok kiracılı (multi-tenant) kafe yönetim ve QR sipariş sistemi.

## Teknoloji Stack

- **Next.js 14+** (App Router)
- **TypeScript**
- **TailwindCSS**
- **Supabase** (PostgreSQL, Realtime, Auth)

## Özellikler

- ✅ Çok kiracılı mimari (her kafe için izole veri)
- ✅ Row Level Security (RLS) ile veri güvenliği
- ✅ QR kod ile masa siparişi
- ✅ Gerçek zamanlı sipariş takibi (Realtime subscriptions)
- ✅ Kafe, masa, kategori ve ürün yönetimi
- ✅ Sipariş ve bildirim sistemi

## Kurulum

### 1. Bağımlılıkları Yükle

```bash
npm install
```

### 2. Supabase Projesi Oluştur

1. [Supabase](https://supabase.com) üzerinde yeni bir proje oluşturun
2. Proje ayarlarından `SUPABASE_URL` ve `SUPABASE_ANON_KEY` değerlerini alın

### 3. Çevre Değişkenlerini Ayarla

`.env.local.example` dosyasını `.env.local` olarak kopyalayın ve değerleri doldurun:

```bash
cp .env.local.example .env.local
```

`.env.local` dosyasını düzenleyin:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 4. Veritabanı Şemasını Uygula

Supabase dashboard'da SQL Editor'ü açın ve `supabase/migrations/schema.sql` dosyasındaki SQL komutlarını çalıştırın.

Alternatif olarak Supabase CLI kullanabilirsiniz:

```bash
supabase db push
```

### 5. Geliştirme Sunucusunu Başlat

```bash
npm run dev
```

Tarayıcınızda [http://localhost:3000](http://localhost:3000) adresini açın.

## Proje Yapısı

```
ordexa/
├── src/
│   ├── app/                 # Next.js App Router
│   │   ├── layout.tsx       # Root layout
│   │   ├── page.tsx         # Home page
│   │   └── globals.css      # Global styles
│   ├── lib/
│   │   ├── supabase/        # Supabase client helpers
│   │   │   ├── client.ts    # Client-side Supabase client
│   │   │   └── server.ts    # Server-side Supabase client
│   │   └── utils.ts         # Utility functions
│   └── types/
│       └── supabase.ts      # TypeScript types for Supabase
├── supabase/
│   ├── migrations/
│   │   └── schema.sql       # Database schema and RLS policies
│   └── functions/
│       └── submit-order/    # Edge Function for order submission
│           └── index.ts
├── public/                  # Static assets
├── .env.local.example       # Environment variables template
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── next.config.js
└── README.md
```

## Veritabanı Tabloları

- **cafes**: Kafe bilgileri
- **profiles**: Kullanıcı profilleri (auth.users uzantısı)
- **tables**: Kafe masaları
- **categories**: Ürün kategorileri
- **products**: Ürünler
- **orders**: Siparişler
- **order_items**: Sipariş kalemleri
- **notifications**: Bildirimler

## RLS Politikaları

Tüm tablolarda Row Level Security (RLS) aktiftir. Her tabloda `cafe_id` alanı bulunur ve tüm sorgular bu filtre ile yapılır.

- **Public**: Aktif kafeler, masalar, kategoriler ve ürünler herkes tarafından görülebilir
- **Cafe Staff**: Kendi kafelerinin verilerini yönetebilir
- **Users**: Kendi profillerini ve bildirimlerini yönetebilir

## Edge Functions

### submit-order

QR siparişleri için kullanılan Edge Function.

**Endpoint**: `/functions/v1/submit-order`

**Request Body**:
```json
{
  "cafe_id": "uuid",
  "table_id": "uuid",
  "items": [
    {
      "product_id": "uuid",
      "quantity": 2,
      "special_instructions": "Acı olmasın"
    }
  ],
  "customer_name": "Ahmet Yılmaz",
  "customer_phone": "+905551234567",
  "special_requests": "Çatal bıçak istiyorum",
  "is_takeaway": false
}
```

## Lisans

MIT
