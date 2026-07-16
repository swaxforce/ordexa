# İşletme Oluşturma, Menü İçe Aktarma ve Stok Yönetimi Mimari Tasarım Planı

Bu belge; Adisyo platformunun çok kiracılı (multi-tenant) yapısını, onboarding süreçlerini, toplu ürün/menü yönetimini ve manuel stok takip sistemini (MVP) ele alan kapsamlı analiz ve teknik tasarım dokümanıdır.

---

## 1. Mevcut Kafe Oluşturma Akışındaki Problemler

Mevcut kod tabanı ve veritabanı akışı incelendiğinde, ölçeklenebilirliği, güvenliği ve çok kiracılı (multi-tenant) izolasyonu tehdit eden kritik mimari sorunlar tespit edilmiştir:

1. **Otomatik Fallback / Gevşek Eşleşmeler**:
   - `AdminTablesContent` bileşeninde `cafeId` veya `targetCafeId` bulunamazsa, veritabanından `limit(1)` ile dönen ilk rastgele kafenin (`anyCafe[0]`) ID'sinin atanması gibi güvensiz bir fallback mantığı mevcuttur. Bu durum multi-tenant izolasyonunu tamamen kırmakta, bir kafe sahibinin başka bir kafenin masalarını/siparişlerini görmesine veya manipüle etmesine neden olmaktadır.
2. **URL ve localStorage Üzerinden Otomatik Kayıt/Oluşturma**:
   - URL parametreleri veya lokal depolama (`localStorage.getItem('current_cafe_id')`) üzerinden dinamik olarak kafe/masa oluşturulması veya kurgulanması veri kirliliğine ve güvenlik açıklarına davetiye çıkarmaktadır.
3. **Client-side Çoklu İstekler (N+1 Query Problemi)**:
   - Yeni bir kafe oluşturulduktan sonra, masaların, kategorilerin ve profillerin tek tek istemci (client) tarafından sıralı API/Supabase istekleriyle eklenmesi ağı yormakta, ağ kesintilerinde tutarsız veriler (örneğin profili oluşmuş ama masaları oluşmamış yarıda kalmış kafeler) bırakmaktadır.
4. **Zayıf Parola & Hardcoded Değerler**:
   - `/api/audit/check-weak-passwords` gibi servislerde görüldüğü üzere, varsayılan olarak `123456` gibi zayıf parolaların kullanılması ve merkezi denetim eksikliği güvenlik zafiyeti yaratmaktadır.
5. **Marka (Brand) ve Şube (Branch) Ayrımının Olmaması**:
   - Mevcut modelde sadece tek bir `cafes` tablosu bulunmakta ve tüm operasyonlar doğrudan `cafe_id` üzerinden yürütülmektedir. Bu durum, birden fazla şubesi olan zincir işletmelerin (multi-branch) tek bir çatı altından (organizasyon/marka) yönetilmesini imkansız kılmaktadır.

---

## 2. Sadeleştirilmiş Veri Modeli

Gereksiz karmaşıklıktan kaçınarak, gelecekte araya **Brand (Marka)** katmanının eklenmesini engellemeyecek şekilde tasarlanan 3 seviyeli hedef veri hiyerarşisi:

```
Platform (Merkezi Yönetim)
└── Organizations (İşletme / Tüzel Kişilik)
    └── Branches (Şube / Fiziksel Nokta)
```

### Gelecekte Brand (Marka) Desteği Nasıl Eklenecek?
Sistem şimdilik doğrudan `Organizations` -> `Branches` ilişkisini kurar. Gelecekte bir zincir marka yapısı gerektiğinde:
- `brands` tablosu eklenir (`organization_id` FK ile).
- `branches` tablosuna nullable `brand_id` kolonu eklenir.
- Mevcut şubeler doğrudan organizasyona bağlı kalırken, markalı şubeler ilgili markaya bağlanarak hiyerarşi bozulmadan genişletilir.

---

## 3. Önerilen Tablo ve Kolonlar

Yeni veri modelini destekleyecek ve mevcut kısıtları çözecek PostgreSQL şeması:

### 3.1. `organizations` (İşletmeler)
Platform yöneticisinin merkezi olarak oluşturduğu ana şirket/tüzel kişilik tanımı.
```sql
CREATE TABLE public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    tax_number VARCHAR(50),
    tax_office VARCHAR(100),
    owner_name VARCHAR(100) NOT NULL,
    owner_email VARCHAR(255) NOT NULL UNIQUE,
    owner_phone VARCHAR(50),
    business_type VARCHAR(50) NOT NULL, -- 'cafe', 'restaurant', 'bakery', 'shisha'
    is_active BOOLEAN NOT NULL DEFAULT true,
    archived_at TIMESTAMP WITH TIME ZONE,
    archived_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

### 3.2. `branches` (Şubeler)
Operasyonel işlemlerin döndüğü ve tüm verilerin bağlandığı fiziksel lokasyonlar.
```sql
CREATE TABLE public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    address TEXT,
    phone VARCHAR(50),
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    archived_at TIMESTAMP WITH TIME ZONE,
    archived_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

### 3.3. `stations` (Hazırlama İstasyonları)
Siparişlerin yönlendirileceği mutfak, bar, ocakbaşı gibi birimler.
```sql
CREATE TABLE public.stations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL, -- 'kitchen', 'bar', 'nargile', 'bakery'
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

### 3.4. `stock_movements` (Stok Hareket Geçmişi)
Manuel stok yönetimi ve tüm giriş-çıkışların, firelerin loglandığı operasyonel tablo.
```sql
CREATE TYPE stock_movement_type AS ENUM (
    'initial',
    'manual_add',
    'manual_remove',
    'count_adjustment',
    'waste',
    'complimentary',
    'correction'
);

CREATE TABLE public.stock_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL, -- products tablosuna FK
    movement_type stock_movement_type NOT NULL,
    quantity_before DECIMAL(10,2) NOT NULL,
    quantity_change DECIMAL(10,2) NOT NULL,
    quantity_after DECIMAL(10,2) NOT NULL,
    reason TEXT,
    user_id UUID, -- İşlemi yapan profiles.id
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

---

## 4. `create_business` Transaction veya RPC Tasarımı

Platform yöneticisi bir işletme oluştururken tüm adımların tek bir veritabanı transaction'ında güvenli bir şekilde koşturulması gerekir. Bu işlem için bir PostgreSQL **Store Procedure / RPC** (`create_business`) tanımlanmalıdır:

```sql
CREATE OR REPLACE FUNCTION public.create_business(
    p_org_name VARCHAR(255),
    p_owner_name VARCHAR(100),
    p_owner_email VARCHAR(255),
    p_owner_phone VARCHAR(50),
    p_business_type VARCHAR(50),
    p_branch_name VARCHAR(255),
    p_table_count INT,
    p_initial_password TEXT
) RETURNS JSONB AS $$
DECLARE
    v_org_id UUID;
    v_branch_id UUID;
    v_profile_id UUID;
    v_branch_slug VARCHAR(100);
    v_i INT;
    v_recommended_stations TEXT[];
    v_station TEXT;
    v_response JSONB;
BEGIN
    -- 1. Organization oluştur
    INSERT INTO public.organizations (name, owner_name, owner_email, owner_phone, business_type)
    VALUES (p_org_name, p_owner_name, p_owner_email, p_owner_phone, p_business_type)
    RETURNING id INTO v_org_id;

    -- Slug üret
    v_branch_slug := lower(regexp_replace(p_branch_name, '[^a-zA-Z0-9]+', '-', 'g'));

    -- 2. İlk Branch oluştur
    INSERT INTO public.branches (organization_id, name, slug)
    VALUES (v_org_id, p_branch_name, v_branch_slug)
    RETURNING id INTO v_branch_id;

    -- 3. Owner Kullanıcı için Profile oluştur
    INSERT INTO public.profiles (id, email, full_name, role, cafe_id, password, first_login, is_active)
    VALUES (gen_random_uuid(), p_owner_email, p_owner_name, 'admin', v_branch_id, p_initial_password, true, true)
    RETURNING id INTO v_profile_id;

    -- 4. Varsayılan Ayarları ekle (Şube ayarlarına yaz)
    UPDATE public.branches
    SET settings = jsonb_build_object(
        'currency', 'TRY',
        'tax_rate', 10,
        'show_tax', true,
        'allow_takeaway', true
    )
    WHERE id = v_branch_id;

    -- 5. İşletme türüne göre varsayılan İstasyonları tanımla
    IF p_business_type = 'cafe' THEN
        v_recommended_stations := ARRAY['Mutfak', 'Bar', 'Kasa'];
    ELSIF p_business_type = 'restaurant' THEN
        v_recommended_stations := ARRAY['Sıcak Mutfak', 'Soğuk Mutfak', 'Izgara', 'Bar', 'Kasa'];
    ELSIF p_business_type = 'bakery' THEN
        v_recommended_stations := ARRAY['Fırın', 'Tezgah', 'Kasa'];
    ELSIF p_business_type = 'shisha' THEN
        v_recommended_stations := ARRAY['Nargile Hazırlama', 'Bar', 'Mutfak', 'Kasa'];
    ELSE
        v_recommended_stations := ARRAY['Mutfak', 'Kasa'];
    END IF;

    FOREACH v_station IN ARRAY v_recommended_stations LOOP
        INSERT INTO public.stations (branch_id, name) VALUES (v_branch_id, v_station);
    END LOOP;

    -- 6. Belirtilen sayıda Masaları oluştur
    FOR v_i IN 1..p_table_count LOOP
        INSERT INTO public.tables (cafe_id, table_number, name, capacity, location, is_active)
        VALUES (v_branch_id, v_i::text, 'Masa ' || v_i, 4, 'indoor', true);
    END LOOP;

    v_response := jsonb_build_object(
        'success', true,
        'organization_id', v_org_id,
        'branch_id', v_branch_id,
        'owner_profile_id', v_profile_id,
        'slug', v_branch_slug
    );

    RETURN v_response;
EXCEPTION
    WHEN OTHERS THEN
        -- Herhangi bir hata durumunda tüm işlemler otomatik rollback edilir.
        RAISE EXCEPTION 'İşletme oluşturma işlemi başarısız oldu: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;
```

---

## 5. Platform Admin İşletme Oluşturma Ekranı

Sadece platform yöneticilerinin (Super Admin) erişebileceği `/admin/super/create-business` sayfasında yer alacak kullanıcı arayüzü tasarımı:

### Arayüz Bileşenleri
- **İşletme Bilgileri Kartı**: İşletme Adı, İşletme Türü (Dropdown), Yetkili Adı, Yetkili E-postası, Telefon Numarası.
- **Şube ve Kurulum Kartı**: İlk Şube Adı, Başlangıç Masa Sayısı (Sayı Girişi).
- **Parola Belirleme**: Geçici Parola girdisi (En az 8 karakter, güçlü parola kuralları zorunlu).
- **Yükleme ve Başarı Durumu**:
  - Gönder butonuna basıldığında ekranı kaplayan bir loading spinner gösterilir ve tek bir API isteği ile `/api/admin/create-business` endpoint'ine veri gönderilir.
  - Hata oluşursa, PostgreSQL hata mesajı kullanıcıya anlaşılır şekilde sunulur. Başarılı ise Onboarding Özeti ve Şube QR indirme yönlendirmesi gösterilir.

---

## 6. Kafe Sahibi Onboarding Akışı

Yeni oluşturulan işletmenin yetkilisi ilk kez sisteme giriş yaptığında onu karşılayacak 7 adımlı Onboarding Sihirbazı (Wizard):

1. **Adım 1: Logo, Renkler ve İşletme Bilgileri**
   - Şube logosu, kurumsal renk şeması (Primary, Secondary) seçimi ve adres/telefon bilgilerinin doğrulanması.
2. **Adım 2: İstasyon Seçimi**
   - Sektörüne göre RPC tarafından ön-tanımlı olarak getirilen istasyonların (Mutfak, Bar vb.) onaylanması veya yenilerinin eklenmesi.
3. **Adım 3: Masa Düzenleme**
   - RPC ile toplu oluşturulmuş masaların kapasite, konum (Bahçe, Teras, Salon) bazlı düzenlenmesi.
4. **Adım 4: Menü Ekleme Yöntemi Seçimi**
   - Kullanıcıya sunulan 5 seçenek:
     - Excel/CSV yükle
     - Menü fotoğrafı/PDF yükle
     - Hazır şablondan başla
     - Başka şubeden kopyala
     - Manuel ürün ekle
5. **Adım 5: İçe Aktarılan Ürünleri Kontrol Et**
   - Seçilen yönteme göre içe aktarılan veya şablondan gelen verilerin bir ön izleme tablosunda (Grid) düzenlenmesi ve eksik alanların (fiyat, kategori) giderilmesi.
6. **Adım 6: Stok Miktarlarını Gir**
   - Aktif edilen ürünler için başlangıç stok miktarlarının ve kritik stok uyarı limitlerinin topluca tanımlanması.
7. **Adım 7: QR Kodları Üret**
   - Masaların QR kodlarının yüksek çözünürlüklü olarak üretilmesi, tek tek veya toplu PDF (Baskıya Hazır Şablon) formatında indirilmesi.

---

## 7. İşletme Arşivleme ve Kalıcı Silme Tasarımı

### 7.1. Arşivleme (Yumuşak Silme - Soft Delete)
İşletmeler ve şubeler veritabanından kalıcı olarak silinmek yerine arşivlenmelidir.
- **Veri Alanları**: `is_active = false`, `archived_at = NOW()`, `archived_by = CURRENT_USER_ID`.
- **Avantajı**: Muhasebe kayıtları, geçmiş siparişler, vergi raporları ve audit logları sistemde saklanmaya devam eder.
- **Geri Döndürme**: Platform yöneticisi arşivlenmiş bir işletmeyi dilediği an tekrar `is_active = true` yaparak geri getirebilir.

### 7.2. Kalıcı Silme (Hard Delete)
Yalnızca platform yöneticisinin gerçekleştirebileceği, geri dönüşü olmayan süreçtir.

#### Çok Aşamalı Güvenlik ve Doğrulama Akışı:
1. **İlişki ve Bağlılık Kontrolü**:
   - Sistem, silinmesi istenen şubeye ait aktif siparişleri, bekleyen ödemeleri veya güncel stok hareketlerini sorgular.
   - Eğer aktif veya kapatılmamış finansal/operasyonel kayıt varsa silme butonunu pasifleştirir ve kullanıcıya kapatılması gereken kayıtların listesini gösterir.
2. **Kullanıcı Doğrulaması**:
   - Kullanıcıdan bir input alanına tam olarak `"SİLMEK İSTEDİĞİM İŞLETME ADI"` veya `"KALICI OLARAK SİL"` yazması istenir.
3. **Önce Arşivleme Önerisi**:
   - Ekranda büyük bir uyarı ile "Bu işlem geri alınamaz! Verilerinizin kaybolmaması için işletmeyi arşivlemenizi öneririz" seçeneği sunulur.
4. **Server-side PostgreSQL Cascade Transaction**:
   - Silme işlemi tek bir veritabanı transaction'ında gerçekleştirilir. Siparişler, sipariş detayları, stok hareketleri, bildirimler ve en son branch/organization kaydı silinir.
5. **Audit Log Kaydı**:
   - Kalıcı silme işlemi, silinen verinin kimliğiyle birlikte harici bir platform audit günlüğüne yazılır.
6. **Production Ortamı Ek Koruması**:
   - Üretim (Production) ortamında kalıcı silme tetiklendiğinde platform yöneticisine SMS OTP veya E-posta Doğrulama Kodu (2FA) gönderilir. Doğru kod girilmeden veritabanı transaction'ı başlatılmaz.

---

## 8. Temel Manuel Stok Yönetimi Tasarımı (MVP)

Sade, izlenebilir ve manuel olarak yönetilen stok modülü:

### 8.1. Ürün Ayarları
Her ürün için `products` tablosundaki stok alanları:
- `stock_tracking` (BOOLEAN): Stok takibi açık mı? (Sonsuz stok veya stok takibi yok seçeneği için false yapılabilir).
- `stock` (DECIMAL): Güncel stok miktarı.
- `min_stock_threshold` (DECIMAL): Kritik stok limiti.

### 8.2. Stok Hareketleri Geçmişi
Kullanıcı bir stok miktarını güncellediğinde, arka planda `stock_movements` tablosuna bir log yazılır.

### 8.3. Kritik Stok Uyarıları
- Stok seviyesi `min_stock_threshold` altına düşen ürünler için mutfak panelinde ve admin panelinde kırmızı renkli "Kritik Seviye" uyarısı gösterilir.
- Stok tamamen bittiğinde (stok <= 0 ve stok takibi aktifse):
  - Ürün QR menüde otomatik olarak "Tükendi" durumuna geçer ve sipariş verilemez hale gelir.

---

## 9. Excel/CSV Toplu Ürün İçe Aktarma Tasarımı

### 9.1. Şablon Kolonları
```csv
category,product_name,description,price,currency,station,stock_tracking,stock_quantity,minimum_stock,image_url,icon,allergens,vegan,vegetarian,spicy_level,active,sort_order,sku,barcode
```

### 9.2. İçe Aktarım Adımları (İstemci - Sunucu)
1. **Dosya Yükleme ve Validasyon**:
   - CSV/Excel dosyası yüklenir, istemci tarafında veya API'de parser (xlsx) ile okunur.
   - Kolon eşleştirme (Column Mapping) ekranı gösterilir: Kullanıcı dosyadaki sütunları sistem alanlarıyla eşler.
2. **Ön İzleme Tablosu**:
   - Ayrıştırılan tüm satırlar düzenlenebilir bir grid üzerinde gösterilir.
   - **Hatalı Satırlar**: Geçersiz fiyat (örn: "yüz lira"), eksik ürün adı gibi hatalar kırmızı renkle işaretlenir. Kullanıcı hatayı grid üzerinde düzeltebilir.
3. **Çakışma Politikası (Conflict Resolution)**:
   - Aynı SKU veya ürün adına sahip kayıtlar bulunursa kullanıcıya 3 seçenek sunulur:
     1. *Yeni Oluştur*: Mevcut kayda dokunmadan yeni kayıt ekle.
     2. *Güncelle*: Mevcut kaydın fiyat ve açıklamalarını üzerine yaz.
     3. *Atla*: Değişiklik yapmadan geç.
4. **Batch Insert Transaction**:
   - Doğrulanmış veriler sunucuya tek bir JSON batch halinde gönderilir.
   - Veritabanında tek bir transaction içinde çalışır. Eğer satırlardan birinde beklenmeyen bir veritabanı hatası alınırsa tüm batch rollback edilir ve kısmi veri bırakılmaz.

---

## 10. OCR / PDF Menü Aktarma Tasarımı

1. **Yükleme**: Kafe sahibi mevcut menüsünün PDF dosyasını veya fotoğraflarını (JPEG/PNG) sisteme yükler.
2. **OCR İşleme**:
   - `Tesseract.js` veya bulut tabanlı bir Vision AI servisi ile metinler okunur.
   - Çıkarılan metin blokları yapay zeka entegrasyonu (Gemini veya GPT) vasıtasıyla yapısal JSON formatına dönüştürülür:
     `{ category: "Sıcak İçecekler", name: "Türk Kahvesi", price: 85.00, description: "Geleneksel Türk lezzeti" }`
3. **Doğrudan Kaydetmeme Kuralı**:
   - Yapay zeka çıktısı doğrudan veritabanına **yazılmaz**.
   - Önce düzenlenebilir **Onboarding Ön İzleme Tablosu**'na aktarılır. Kafe sahibi buradaki metin kaymalarını veya OCR hatalarını elle düzelttikten sonra "Onayla ve Kaydet" butonuna basarak toplu insert'ü tetikler.

---

## 11. Toplu Ürün Düzenleme Ekranı (Grid View)

Büyük menüleri yönetmek için hantal kart arayüzleri yerine, **Spreadsheet benzeri Excel Grid arayüzü** tasarlanmıştır:

- **Hızlı Hücre Düzenleme**: Hücreye çift tıklayarak fiyat, stok veya ürün adı anında değiştirilebilir.
- **Toplu Seçim ve İşlemler**:
  - Birden fazla satır seçilerek:
    - Toplu Fiyat Güncelleme (% veya sabit tutar artırma/azaltma).
    - Toplu Kategori/İstasyon Değiştirme.
    - Toplu Aktif/Pasif Yapma veya Arşivleme/Silme.
- **Geri Alma (Undo) Desteği**: Ctrl+Z ile yapılan değişiklikler geçici olarak yerel state üzerinde geri alınabilir.
- **Unsaved Changes Uyarısı**: Sayfadan ayrılmaya çalışıldığında "Kaydedilmemiş değişiklikleriniz var, kaydetmek istiyor musunuz?" uyarısı gösterilir.

---

## 12. Hata ve Rollback Senaryoları

| Senaryo | Olası Hata | Çözüm ve Rollback Stratejisi |
| :--- | :--- | :--- |
| **İşletme Oluşturma** | Zayıf Şifre veya E-posta Çakışması | RPC/Transaction hata fırlatır, oluşturulan organization ve branch veritabanından tamamen rollback edilir. |
| **Excel Menü Import** | Batch ortasında elektrik kesintisi veya sunucu kopması | Batch işlemi tek transaction bloklarında gönderildiğinden, sunucuya ulaşmayan paketler veritabanına hiç yazılmaz. |
| **Yapay Zeka Menü OCR** | Yanlış Fiyat veya Karakter Okuma Hatası | Veri doğrudan veritabanına yazılmadığı ve onay öncesi editörde bekletildiği için kullanıcı arayüzünde manuel düzeltmeyle çözülür. |
| **Kritik Stok Güncelleme** | Eş zamanlı iki personelin stok girmesi (Race Condition) | `stock_movements` loglama yaparken ürün tablosundaki stok alanını atomic operasyonla (`stock = stock + change`) günceller. |

---

## 13. Demo Veri Sıfırlama Stratejisi

Geliştirme ve test süreçlerinde veritabanının kirlenmesini önlemek için:
- Üretim (Production) ortamından tamamen izole edilmiş bir `db_seed` SQL script'i hazırlanmalıdır.
- Test ortamlarında çalıştırılabilen `/api/seed` endpoint'i **sadece** `NODE_ENV === 'development'` veya `NODE_ENV === 'test'` durumlarında aktif olmalıdır. Üretim ortamında bu endpoint çağrıldığında 403 Forbidden dönmelidir.
- Sistem yöneticisinin test işlemlerinden sonra tek tuşla veritabanını temiz bir başlangıç durumuna getirmesini sağlayacak `truncate_demo_data()` PostgreSQL fonksiyonu yazılmalıdır (Bu işlem tenant izolasyonunu bozmamak için sadece belirli demo ID'lerine sahip verileri temizler).

---

## 14. RLS (Row Level Security) Erişim Matrisi

Multi-tenant yapıda güvenliği ve veri izolasyonunu sağlamak için RLS kuralları aşağıdaki şekilde güncellenecektir:

| Tablo | Platform Admin | Organization Owner | Branch Manager | Waiter / Kitchen Staff | Public Customer |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **organizations** | ALL (CRUD) | READ | NONE | NONE | NONE |
| **branches** | ALL (CRUD) | READ/UPDATE | READ/UPDATE | READ | READ (Slug ile) |
| **stations** | ALL | ALL | ALL | READ | NONE |
| **tables** | ALL | ALL | ALL | READ/UPDATE | READ (QR ile) |
| **products** | ALL | ALL | ALL | READ/UPDATE (Stok) | READ |
| **orders** | ALL | READ | ALL | ALL | INSERT (Sadece Kendi Masası) |
| **stock_movements**| ALL | READ | ALL | INSERT | NONE |

---

## 15. Mevcut Hangi Dosyaların Kaldırılacağı veya Refactor Edileceği

Sistemin kararlılığını sağlamak için refactor edilmesi veya silinmesi gereken dosyalar:

1. **`src/app/admin/tables/page.tsx`**:
   - *Refactor*: `limit(1)` içeren fallback kafe getirme mantığı ve `localStorage` kafe slug eşleşmeleri tamamen kaldırılacak. Auth session'dan gelen şube ID'si ve valid UUID kontrolleri zorunlu hale getirilecek.
2. **`src/app/admin/orders/page.tsx`**:
   - *Refactor*: Mobil alt yapışkan menüdeki sert yönlendirmeler (`/admin/kitchen?cafe_id=...`) kaldırılarak, tenant bağlamı güvenli state veya Next.js router segmentleri üzerinden yönetilecek.
3. **`src/lib/db/services/cafeService.ts`**:
   - *Refactor*: `cafes` servisleri `branches` ve `organizations` servislerine dönüştürülecek, çok kiracılı branch sorguları eklenecek.

---

## 16. Adım Adım Uygulanma Sırası

İlgili geliştirmelerin kararlı bir şekilde yayına alınması için önerilen yol haritası:

1. **Faz 1: Veritabanı Şeması ve Migrasyonlar**
   - `organizations`, `branches`, `stations` ve `stock_movements` tablolarının oluşturulması, RLS kurallarının tanımlanması.
2. **Faz 2: PostgreSQL Store Procedure (RPC)**
   - `create_business` fonksiyonunun test ortamında test edilmesi ve seed dataların ayrıştırılması.
3. **Faz 3: Platform Admin Arayüzü**
   - Merkezi onboarding ve yeni işletme oluşturma sayfalarının devreye alınması.
4. **Faz 4: Onboarding Sihirbazı & Stok MVP**
   - Kafe sahibi onboarding wizard'ının kodlanması ve manuel stok hareketleri tablosunun entegrasyonu.
5. **Faz 5: Excel ve OCR Menü İmport**
   - Excel parser kütüphanesinin kurulması, Vision/OCR entegrasyonu ve onaylama grid'inin tasarlanması.

---

## 17. Otomatik Test Senaryoları

Sistem doğruluğu için yazılması önerilen entegrasyon test senaryoları:

1. **Transaction Tutarlılık Testi**:
   - `create_business` RPC'sine geçersiz bir parametre (örn: mükerrer e-posta) gönderildiğinde, masaların veya şubenin kısmen dahi veritabanına yazılmadığının (Rollback) doğrulanması.
2. **Tenant İzolasyon Testi**:
   - `Branch A` kullanıcısının token'ı ile `Branch B`'ye ait bir masayı düzenlemeye veya stok miktarını değiştirmeye çalıştığında HTTP 403 / RLS hata dönüşünün doğrulanması.
3. **Stok Tükendi Kontrolü**:
   - Bir ürünün stoğu 0'a çekildiğinde, ilgili şubenin QR menüsünde ürünün otomatik olarak sepete eklenemez duruma geldiğinin test edilmesi.

---

## 18. MVP’de Uygulanacak ve Sonraya Bırakılacak Parçalar

### 🚀 MVP Kapsamına Dahil Olanlar
- Platform admin paneli üzerinden tekil işletme/şube oluşturma RPC'si.
- İşletme arşivleme ve onaylı kalıcı silme mekanizması.
- Manuel stok yönetimi, kritik stok uyarıları ve stok hareket geçmişi.
- Excel/CSV ile şablon üzerinden toplu ürün içe aktarma ve çakışma yönetimi.
- Menü fotoğraflarından OCR ile ön izleme editörüne ürün çekme akışı.
- Kafe onboarding sihirbazı.

### ⏳ Sonraya Bırakılacaklar (Gelecek Fazlar)
- Reçete (Recipe) bazlı otomatik hammadde/envanter düşüm motoru.
- Online POS entegrasyonları, otomatik faturalandırma ve ödeme gateway'leri.
- Otomatik şube dışı kurye rotalama ve online sipariş paket servis entegrasyonları.
