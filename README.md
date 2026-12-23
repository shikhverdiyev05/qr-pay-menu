# QR Pay Menu

Coffee shop, kafe və restoranlar üçün **multi-tenant QR menyu, sifariş və ödəniş platforması**.
Müştəri masadakı QR kodu skan edir, menyuya baxır, sifariş verir və ödəyir. İşçilər sifarişləri canlı
paneldə qəbul edir, sahibkar isə menyunu, masaları, işçiləri və hesabatları idarə edir. Bir quraşdırma
istənilən sayda məkana xidmət edir və hər məkanın məlumatı digərlərindən ayrıdır.

> **Vəziyyət:** müştəri tətbiqi, sifariş axını, canlı panel, nağd/POS ödəniş və bütün idarəetmə
> hissəsi işləyir, testlərlə yoxlanılıb. **Onlayn ödəniş (Epoint) hələ qoşulmayıb.** Dizayn
> müvəqqətidir. Ətraflı: [Layihənin vəziyyəti](#layihənin-vəziyyəti).

## Mündəricat

- [İmkanlar](#imkanlar)
- [Layihənin vəziyyəti](#layihənin-vəziyyəti)
- [Sistem necə işləyir](#sistem-necə-işləyir)
- [Texnologiyalar](#texnologiyalar)
- [Fayl strukturu](#fayl-strukturu)
- [Lokal qurulum](#lokal-qurulum)
- [Əmrlər](#əmrlər)
- [Testlər](#testlər)
- [Deploy](#deploy)
- [Production-dan əvvəl](#production-dan-əvvəl)
- [Kod yazanlar üçün qaydalar](#kod-yazanlar-üçün-qaydalar)

## İmkanlar

**Müştəri (qeydiyyatsız, telefonda)**

- QR skan edən kimi həmin masanın menyusu açılır: kateqoriyalar və alt kateqoriyalar, şəkillər, allergenlər, seçimlər
  (ölçü, əlavələr və onların qiymətləri).
- Səbət, xidmət haqqı ilə yekun məbləğ, ödəniş üsulunun seçimi (onlayn, POS terminal, nağd).
- Sifarişin statusu canlı yenilənir: qəbul edildi, hazırlanır, hazırdır, verildi.
- Azərbaycan, ingilis və rus dilləri.

**İşçi paneli (`/admin`)**

| Rol           | Nə edə bilər                                                                      |
| ------------- | --------------------------------------------------------------------------------- |
| `staff`       | Sifarişləri görür, statusunu dəyişir, nağd/POS ödənişi qeyd edir                  |
| `manager`     | Üstəlik menyu, masalar və QR kodlar, sifariş ləğvi, hesabatlar                    |
| `owner`       | Üstəlik işçilər, məkan ayarları, ödəniş ayarları, geri qaytarma, audit jurnalı    |
| `super_admin` | Platforma admini: məkan yaradır, bütün məkanlara baxır (geri qaytarma edə bilməz) |

- Yeni sifariş gələndə səs siqnalı və canlı yenilənən sifariş lövhəsi.
- Masalar üçün QR kodlar: PNG, loqo ilə, çap və ya PDF. QR kodu yeniləmək köhnəsini dərhal etibarsız edir.
- Hesabatlar: satış qrafiki, ən çox satılanlar, CSV ixracı.
- `owner` və `super_admin` üçün iki faktorlu giriş (TOTP) məcburidir.

## Layihənin vəziyyəti

İş master prompt-dakı ([qr-menu-payment-master-prompt.md](qr-menu-payment-master-prompt.md)) fazalarla
gedir.

| Faza | Məzmun                                                                               | Vəziyyət                               |
| ---- | ------------------------------------------------------------------------------------ | -------------------------------------- |
| 0    | Monorepo, alətlər, CI, baza modelləri, autentifikasiya, rollar, tenant izolyasiyası  | ✅ Hazır (PR #6)                       |
| 1    | QR menyu, səbət, sifariş, canlı işçi paneli, nağd/POS ödəniş                         | ✅ Hazır (PR #6)                       |
| 2    | **Onlayn ödəniş**: ödəniş səhifəsi, callback, imza yoxlaması, geri qaytarma          | 🟡 Hazır, yalnız Epoint adapteri qalıb |
| 3    | Məkan idarəsi, menyu redaktoru, işçilər, hesabatlar, audit, hüquqi səhifələr         | ✅ Hazır (PR #7)                       |
| 4    | Təhlükəsizlik auditi (OWASP), E2E testlər, performans, deploy hazırlığı, xəta izləmə | ✅ Hazır (PR #8)                       |

**Qalan işlər**

- **Epoint adapteri (Faza 2-nin son hissəsi).** Onlayn ödənişin bütün axını hazırdır və test
  bankı (`PAYMENT_PROVIDER=mock`) ilə yoxlanılır:
  - ödənişin başlanması və bank səhifəsinə yönləndirmə;
  - imzalı callback, onun idempotent emalı və məbləğin yoxlanması;
  - callback gəlməyəndə bankdan statusun soruşulması (reconciliation);
  - ödənilməmiş sifarişlərin ləğvi;
  - bank vasitəsilə tam və ya qismən geri qaytarma;
  - ödənilmiş onlayn sifariş rədd və ya ləğv ediləndə pulun avtomatik qaytarılması;
  - uğurlu, uğursuz və gözləmə ekranları, qəbz.

  Qalan iş [`PaymentProvider`](apps/api/src/modules/payments/provider.ts) interfeysini Epoint
  sənədinə görə yazmaq və onu [providers.ts](apps/api/src/modules/payments/providers.ts)-ə əlavə
  etməkdir. Bundan sonra məkanın Epoint açarlarını daxil etmək üçün ayar formu, Apple Pay və
  Google Pay qalır. Bunlar üçün Epoint sənədi və test açarları lazımdır.

- **Son dizayn.** İndiki görünüş müvəqqətidir.
- **E-poçt göndərmə** hazırdır və istənilən SMTP xidməti ilə işləyir (`SMTP_URL`, `MAIL_FROM`). Xidmət
  seçilib açarı yazılana qədər parol bərpası linki yalnız development loquna düşür.
- **Şəkillər üçün CDN (istəyə bağlı).** Şəkillər MongoDB-də saxlanılır. Trafik artsa, S3 və ya
  Cloudinary daha sərfəli olar.
- **Hüquqi mətnlər** şablondur, hüquqşünas yoxlamalıdır.

Təhlükəsizlik yoxlamasının (OWASP A01–A10) nəticəsi: [docs/security.md](docs/security.md).

## Sistem necə işləyir

### Ümumi sxem

```text
 Telefon / brauzer
        │  https://menu.example.com  (bir domen)
        ▼
 ┌──────────────────────┐      /api/*  və  /api/socket.io
 │  apps/web  (Next.js) │ ───────────────────────────────┐
 │  səhifələr, CSP,     │                                ▼
 │  dil seçimi          │                    ┌──────────────────────┐
 └──────────────────────┘                    │  apps/api  (Express) │
                                             │  REST + Socket.IO    │
                                             └──────┬────────┬──────┘
                                                    │        │
                                              ┌─────▼──┐  ┌──▼─────┐
                                              │MongoDB │  │ Redis  │
                                              └────────┘  └────────┘
```

- Brauzer **yalnız web domeni ilə** danışır. Next.js `/api/*` sorğularını API-yə ötürür
  (rewrite). Buna görə cookie-lər `SameSite=Strict` ola bilir və CORS lazım olmur.
- **MongoDB** bütün məlumatı saxlayır: məkanlar, menyu və şəkillər, masalar, sifarişlər, ödənişlər,
  istifadəçilər, audit jurnalı. Pul həmişə qəpiklə tam ədəddir (`1250` = 12,50 ₼).
- **Redis** sorğu limitlərini, giriş bloklarını, sessiyaları və Socket.IO hadisələrini saxlayır. Bir
  neçə API nüsxəsi işləsə, canlı yeniləmələr Redis vasitəsilə hamısına çatır.
- **`packages/shared`** rolları, icazələri, sifariş statuslarının keçid qaydalarını, pul hesabını və
  Zod sxemlərini saxlayır. Həm API, həm web eyni qaydaları buradan götürür.

### QR kod və masa sessiyası

1. Hər masanın gizli, təsadüfi tokeni var. QR kod `https://<domen>/t/<token>` ünvanına aparır.
2. Müştəri skan edəndə web `POST /api/v1/public/sessions` çağırır. API tokeni yoxlayır və brauzerə
   həmin masaya bağlı `qp_table` cookie-si verir. Sonra müştəri `/menu` səhifəsinə keçir.
3. Bundan sonrakı bütün müştəri sorğuları bu cookie ilə işləyir. Müştəri başqa masanın və ya
   məkanın sifarişini görə bilməz.
4. Paneldə "QR-u yenilə" köhnə tokeni ləğv edir. Çap olunmuş köhnə QR artıq işləmir.

### Sifarişin həyat dövrü

```text
 onlayn:   awaiting_payment ──(ödəniş uğurlu)──► pending
 POS/nağd:                                       pending
                                                    │
                     ┌──────────── rejected ◄───────┤ (işçi rədd edir)
                     │                              ▼
                     │                          confirmed ─► preparing ─► ready ─► served ─► completed
                     │                              (istənilən mərhələdə: cancelled)
```

- Keçidlər [state-machine.ts](packages/shared/src/state-machine.ts)-də yazılıb. Qadağan olunmuş keçid
  API-də `409` qaytarır.
- Ödənilmiş **onlayn** sifariş rədd və ya ləğv ediləndə qalan məbləğ əvvəlcə bank vasitəsilə
  müştərinin kartına qaytarılır, sonra status dəyişir. Bank qaytarmanı qəbul etməsə (`502
REFUND_FAILED`), sifariş olduğu kimi qalır. Nağd və ya POS ilə alınmış pul isə əvvəlcə əl ilə
  qaytarılmalıdır.
- Qiymətləri **server** hesablayır. Brauzerdən gələn məbləğə etibar edilmir.
- Hər status dəyişikliyi Socket.IO ilə həm müştəriyə (`/customer`), həm panelə (`/admin`) çatdırılır.

### Ödəniş üsulları

| Üsul          | Müştəri nə vaxt ödəyir                     | Sifariş mətbəxə nə vaxt düşür |
| ------------- | ------------------------------------------ | ----------------------------- |
| Onlayn (kart) | Sifarişdən **əvvəl**, Epoint səhifəsində   | Ödəniş təsdiqlənəndən sonra   |
| POS terminal  | Yeməkdən **sonra**, ofisiant terminalı ilə | Dərhal                        |
| Nağd          | Yeməkdən **sonra**                         | Dərhal                        |

POS və nağd ödənişi işçi paneldə "ödənildi" kimi qeyd edir. Sifariş ödənilmədən `completed` ola
bilməz. Kart məlumatları (nömrə, CVV, müddət) heç vaxt bu sistemdən keçmir: onlayn ödəniş tam
provayderin (Epoint) səhifəsində olur.

Onlayn ödəniş belə gedir:

1. Sifariş `awaiting_payment` statusunda yaranır. İşçi onu hələ görmür.
2. Müştəri qaydalarla razılaşır, "Ödə" düyməsini basır və bankın səhifəsinə keçir.
3. Bankın serverə göndərdiyi imzalı callback yoxlanılır: imza, məbləğ və valyuta. Ödənişi yalnız
   callback təsdiqləyir. Müştərinin brauzerinin geri qayıtması heç nəyi sübut etmir.
4. Ödəniş təsdiqlənəndə sifariş `pending` statusuna keçir və panelə yeni sifariş kimi düşür.
5. Callback gecikərsə, server 2 dəqiqədən sonra ödənişin statusunu bankdan özü soruşur.
   30 dəqiqə ərzində ödənilməyən sifariş ləğv olunur.

Lokal sınaq üçün `.env`-də `PAYMENT_PROVIDER=mock` yazın. Onda bank səhifəsinin yerinə "Test
bankı" açılır, orada uğurlu və ya uğursuz ödənişi seçmək olur. Production-da `mock` qəbul
edilmir.

### Təhlükəsizlik

- **Tenant izolyasiyası:** hər sorğu məkana görə süzülür. `venueId` filteri olmayan query xəta verir.
- **Giriş:** argon2 ilə parol, qısa ömürlü access cookie və yenilənən refresh cookie, 5 uğursuz
  cəhddən sonra 15 dəqiqəlik blok, `owner`/`super_admin` üçün 2FA.
- **CSRF:** dəyişdirici sorğular `X-CSRF-Token` başlığı tələb edir.
- **CSP:** hər səhifəyə ayrıca nonce, kənar skript yoxdur.
- **Audit jurnalı:** vacib əməliyyatlar dəyişdirilə bilməyən jurnala yazılır.
- **Xəta izləmə (Sentry, istəyə bağlı):** cookie, başlıq, sorğu body-si və istifadəçi məlumatı
  göndərilmir.

## Texnologiyalar

| Hissə   | Texnologiya                                                                          |
| ------- | ------------------------------------------------------------------------------------ |
| Web     | Next.js 16, React, Tailwind CSS 4, next-intl, TanStack Query, Zustand                |
| API     | Node 24, Express 5, Mongoose 9, Zod 4, Socket.IO, ioredis, jose (JWT), argon2, sharp |
| Baza    | MongoDB (replica set), Redis                                                         |
| Testlər | Vitest, Supertest, Playwright, Lighthouse                                            |
| Alətlər | pnpm workspaces, TypeScript, ESLint, Prettier, Husky, commitlint, GitHub Actions     |

## Fayl strukturu

```text
qr-pay-menu/
├── apps/
│   ├── api/                       Express API
│   │   ├── src/
│   │   │   ├── server.ts          giriş nöqtəsi: baza, Redis, HTTP, Socket.IO, səliqəli dayanma
│   │   │   ├── app.ts             middleware-lər və bütün marşrutların cədvəli (MOUNTS)
│   │   │   ├── config/            env yoxlaması (Zod), MongoDB, Redis, icazəli originlər
│   │   │   ├── middleware/        auth, icazə, CSRF, helmet, sorğu limiti, xəta cavabı
│   │   │   ├── models/            Mongoose modelləri və tenant qoruyucusu (forVenue)
│   │   │   ├── modules/           hər mövzu öz routes/service faylları ilə
│   │   │   │   ├── auth/          giriş, refresh, 2FA, parol bərpası
│   │   │   │   ├── public/        müştəri: masa sessiyası, menyu, sifariş
│   │   │   │   ├── orders/        panel sifarişləri, statuslar, ödəniş üsulları
│   │   │   │   ├── payments/      provayder interfeysi, callback, reconciliation, geri qaytarma
│   │   │   │   ├── menu/          kateqoriya, məhsul, seçimlər, şəkillər
│   │   │   │   ├── tables/        masalar və QR tokenləri
│   │   │   │   ├── users/         işçilər
│   │   │   │   ├── venues/        məkan ayarları
│   │   │   │   ├── reports/       satış hesabatları, CSV
│   │   │   │   ├── audit/         audit jurnalı
│   │   │   │   └── platform/      super_admin: məkanların idarəsi
│   │   │   ├── realtime/          Socket.IO server və hadisə şini
│   │   │   ├── openapi/           API sənədi (OpenAPI) və Swagger UI
│   │   │   ├── lib/               şifrələmə, parol, şəkil emalı, loq, audit, Sentry
│   │   │   ├── seed.ts            demo məkan və istifadəçilər
│   │   │   ├── demo-menu.ts       demo menyu: 5 kateqoriya, 10 alt kateqoriya, 50 məhsul
│   │   │   ├── demo-images.ts     demo şəkillərin linkləri və müəllif məlumatı
│   │   │   ├── qr.ts              masaların QR kodlarını fayla yazır
│   │   │   ├── import-menu.ts     menyunu başqa bazadan idxal edir (pnpm menu:import)
│   │   │   └── db-indexes.ts      baza indekslərini yaradır (deploy addımı)
│   │   ├── test/                  inteqrasiya testləri (Vitest + Supertest)
│   │   └── Dockerfile
│   ├── web/                       Next.js tətbiqi
│   │   ├── app/[locale]/
│   │   │   ├── (customer)/        t/[token], menu, cart, orders, orders/[id]
│   │   │   ├── admin/             login, two-factor, forgot/reset-password
│   │   │   │   └── (panel)/       sifarişlər, menu, tables, staff, payments,
│   │   │   │                      reports, settings, audit, venues
│   │   │   └── legal/[slug]/      məxfilik, şərtlər, geri qaytarma, ödəniş təhlükəsizliyi, cookie, haqqımızda
│   │   ├── components/            customer/, admin/ və ortaq UI komponentləri
│   │   ├── lib/                   API klienti, CSP, tarixlər, canlı hadisələr, Sentry, hüquqi mətnlər
│   │   ├── stores/cart.ts         səbət (Zustand)
│   │   ├── messages/              az.json, en.json, ru.json
│   │   ├── i18n/                  dil marşrutlaması
│   │   ├── proxy.ts               hər sorğuya CSP nonce və dil yönləndirməsi
│   │   ├── next.config.ts         /api rewrite, təhlükəsizlik başlıqları
│   │   ├── vercel.json            Vercel build ayarları
│   │   └── Dockerfile
│   └── e2e/                       Playwright testləri və Lighthouse ölçməsi
│       ├── tests/                 müştəri və admin ssenariləri
│       └── scripts/               build, test API-ni işə salma, Lighthouse
├── packages/
│   └── shared/                    API və web üçün ortaq kod
│       └── src/                   rollar, icazələr, statuslar, pul, Zod sxemləri
├── docs/security.md               OWASP yoxlaması və açıq məsələlər
├── .github/                       CI (lint, test, build, E2E, Lighthouse) və Dependabot
├── render.yaml                    Render: API və Redis (Blueprint)
├── docker-compose.yml             lokal MongoDB + Redis, `--profile app` ilə bütün sistem
├── .env.example                   bütün mühit dəyişənləri, izahlı
└── qr-menu-payment-master-prompt.md   layihənin tələbləri
```

## Lokal qurulum

Lazımdır: **Docker** və **pnpm 12** (`npm i -g pnpm`). Node 24-ü pnpm layihə üçün özü yükləyir.

```bash
pnpm install
cp .env.example .env    # JWT_SECRET, CSRF_SECRET və ENCRYPTION_KEY doldurulmalıdır
pnpm infra:up           # MongoDB (replica set) və Redis, Docker-də
pnpm seed               # demo məkan və istifadəçilər, parol ekrana yazılır
pnpm dev                # web: http://localhost:3000, API: http://localhost:4000
pnpm qr                 # masaların QR kodları: qr-codes/demo-coffee/index.html
```

- **Müştəri kimi:** QR kodu eyni Wi-Fi-dakı telefonla skan edin. Kompüterin lokal IP-si dəyişsə,
  `pnpm dev`-i yenidən başladın və `pnpm qr`-i təkrarlayın. Real domen üçün:
  `pnpm qr --url=https://menu.example.com --venue=slug`.
- **İşçi kimi:** http://localhost:3000/admin
- **Demo istifadəçilər:** `admin@demo.test`, `owner@demo.test`, `manager@demo.test`, `staff@demo.test`.
- `pnpm seed --reset` demo məkanı **bütün məlumatı ilə birgə** silib yenidən yaradır, QR kodlar da
  dəyişir. Baza lokal deyilsə, `seed` yalnız `--remote` ilə işləyir.
- Seed demo şəkilləri internetdən endirib WebP-yə çevirir və bazada saxlayır. `--no-images` ilə
  şəkilsiz yaradır (E2E testləri belə işləyir).

## Əmrlər

| Əmr                                       | Nə edir                                            |
| ----------------------------------------- | -------------------------------------------------- |
| `pnpm dev`                                | Web və API-ni development rejimində işə salır      |
| `pnpm test`                               | Unit və inteqrasiya testləri (`infra:up` lazımdır) |
| `pnpm e2e`                                | Brauzer testləri (Playwright, Chrome)              |
| `pnpm lint`, `pnpm typecheck`             | Kod yoxlaması                                      |
| `pnpm format`                             | Prettier ilə formatlama                            |
| `pnpm build`                              | Production build                                   |
| `pnpm seed`, `pnpm qr`                    | Demo məlumat və QR kodlar                          |
| `pnpm db:indexes`                         | Baza indeksləri (deploy addımı)                    |
| `pnpm menu:import --venue=<slug>`         | Menyunu başqa bazadan idxal edir                   |
| `docker compose --profile app up --build` | Bütün sistemi konteynerlərdə işə salır             |

**API sənədi:** http://localhost:3000/api/v1/docs (yalnız development), JSON:
`/api/v1/openapi.json`. Yeni marşrut [document.ts](apps/api/src/openapi/document.ts)-ə də yazılmalıdır,
əks halda test düşür.

## Testlər

- **Unit və inteqrasiya** (`pnpm test`): `qrpay_test` bazası və Redis-in 15 nömrəli bazası.
- **E2E** (`pnpm e2e`): production build-i 3100/4100 portlarında, `qrpay_e2e` bazası və Redis-in
  14 nömrəli bazası ilə. Dev serverə, demo məlumata və `.env`-ə toxunmur. Ssenarilər: QR-dan
  sifarişə və ödənişə qədər tam müştəri axını, sifarişin rədd edilməsi, admin 2FA, menyu redaktəsi,
  QR yeniləmə, rol icazələri, 404 və CSP.
- **CI** hər PR-da lint, typecheck, test, build və E2E işlədir, Lighthouse ballarını job xülasəsinə
  yazır.

## Deploy

Sistem iki hissədən ibarətdir və onların tələbləri fərqlidir:

| Hissə      | Harada                                   | Səbəb                                                                                        |
| ---------- | ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `apps/web` | Vercel                                   | Adi Next.js tətbiqidir                                                                       |
| `apps/api` | Render (Docker)                          | Daim işləyən server lazımdır: Socket.IO və Redis bağlantısı. Vercel funksiyaları uyğun deyil |
| Redis      | Render Key Value (API ilə birgə yaranır) | Yalnız Render-in daxili şəbəkəsindən açıqdır                                                 |
| MongoDB    | MongoDB Atlas, ayrıca `qrpaymenu_db`     | Başqa tətbiqlərin bazası ilə qarışmır                                                        |

Şəkillər MongoDB-də saxlanılır (`images` kolleksiyası), ona görə diski olmayan və ya diski hər
başlanğıcda silinən hostinqlərdə də itmir.

### 1. MongoDB Atlas

1. **Database Access:** bu sistem üçün ayrıca istifadəçi yaradın, hüququ yalnız `qrpaymenu_db` bazasına
   `readWrite` olsun. Menyu başqa bazadan idxal olunursa (aşağıda), həmin baza üçün `read` əlavə edin.
2. **Network Access:** Render-in pulsuz planının sabit IP-si yoxdur, ona görə `0.0.0.0/0` əlavə
   etmək lazımdır. Bu halda bazanı yalnız güclü parol qoruyur.
3. Bağlantı sətri baza adı ilə: `mongodb+srv://<user>:<parol>@<klaster>/qrpaymenu_db?retryWrites=true&w=majority`.

### 2. Render (API və Redis)

[render.yaml](render.yaml) hər şeyi təsvir edir: API-nin Docker image-i, sağlamlıq yoxlaması
(`/readyz`), hər başlanğıcda indekslərin yaradılması, Redis və avtomatik yaradılan secret-lər.

1. Render → **New → Blueprint** → GitHub repozitoriyasını seçin. Render `render.yaml`-ı oxuyur.
2. Soruşulan dəyərlər: `MONGODB_URI` (yuxarıdakı sətir), `WEB_ORIGINS` (hələ bilinmirsə,
   `https://example.com` yazın, Vercel-dən sonra dəyişəcəksiniz), `SENTRY_DSN` (boş qala bilər),
   `SMTP_URL` və `MAIL_FROM` (e-poçt üçün, aşağıdakı qeydə baxın).
3. **Apply.** Build bitəndən sonra `https://<servis>.onrender.com/readyz` `"status":"ready"` qaytarmalıdır.
4. `ENCRYPTION_KEY`-in dəyərini (Environment bölməsi) etibarlı yerdə saxlayın.

**Avtomatik deploy (CD):** `main`-ə hər birləşmədən sonra GitHub Actions yoxlamaları (`check`,
`e2e`, `docker`) işləyir. Render API-ni yalnız hamısı keçəndə yenidən qurur
(`autoDeployTrigger: checksPass`). Yoxlama uğursuz olsa, köhnə versiya işləməyə davam edir.

Pulsuz plan 15 dəqiqə sorğu gəlməyəndə yatır, ilk sorğu ~1 dəqiqə gecikə bilər.

**E-poçt:** Render-in pulsuz veb servisləri SMTP portlarına (25, 465, 587) çıxa bilmir. Gmail SMTP
yalnız ödənişli instansda (Starter və yuxarı) işləyir. Pulsuz planda `SMTP_URL`-i boş saxlayın:
parol bərpası linkləri onda Render loqlarına yazılır.

`PAYMENT_PROVIDER` istehsalda `none`-dır: test bankı (`mock`) orada qəbul olunmur, onlayn ödəniş
Epoint qoşulana qədər görünmür. Nağd və POS terminal işləyir.

### 3. Vercel (web)

1. Vercel → **Add New → Project** → eyni repozitoriya. **Root Directory:** `apps/web`.
   Qalan build ayarları [apps/web/vercel.json](apps/web/vercel.json)-dadır.
2. **Environment Variables:**
   - `API_URL` = `https://<servis>.onrender.com`
   - `ENABLE_EXPERIMENTAL_COREPACK` = `1` (layihənin pnpm versiyası üçün)
3. **Deploy.** `API_URL` build zamanı rewrite-a yazılır: dəyişsə, yenidən deploy lazımdır.
4. Render-də `WEB_ORIGINS`-i Vercel ünvanı ilə əvəz edin (məsələn `https://qrpay.vercel.app`).

### 4. Məlumat

Bu əmrlər kompüterinizdən, `MONGODB_URI` Atlas-dakı `qrpaymenu_db` bazasını göstərəndə işlədilir:

```bash
pnpm seed --remote                                          # demo məkan, işçilər, 10 masa
pnpm menu:import --venue=demo-coffee --replace --remote     # menyu coffee_shop bazasından
pnpm qr --url=https://<vercel-ünvanı> --venue=demo-coffee   # çap üçün QR kodlar
```

`menu:import` mənbə bazanın (`--source-db`, susmaya görə `coffee_shop`) `categories` və
`products` kolleksiyalarını **yalnız oxuyur**. Təkrar işlədiləndə ad, təsvir, qiymət, stok və sıra
mənbəyə uyğun yenilənir, paneldə əlavə olunan seçimlər və allergenlər qalır. `--replace` idxaldan
gəlməyən kateqoriya və məhsulları silir. `--images=https://sayt` mənbədəki `/images/...`
yollarındakı şəkilləri də gətirir. Mənbə başqa klasterdədirsə, `MENU_SOURCE_URI` verin.

### Yoxlama siyahısı

- Telefonda QR → menyu → sifariş, paneldə sifarişin canlı görünməsi. Vercel rewrite-ı WebSocket-i
  ötürmür, Socket.IO HTTP long-polling-ə keçir: canlı yeniləmə gecikmədən gəlməlidir.
- `owner@demo.test` ilə giriş 2FA qurulmasını istəməlidir.
- `TRUST_PROXY=2` (Vercel → Render proxy → API) müştərinin real IP-sini verməlidir: fərqli
  şəbəkələrdən giriş limitləri ayrı işləməlidir.

### Docker (hər iki hissə bir serverdə)

1. `.env`-dəki dəyərlərlə yanaşı `NODE_ENV=production`, real `WEB_ORIGINS`, parollu və TLS-li
   `MONGODB_URI` və `REDIS_URL` qoyun. Secret-lər: `openssl rand -base64 48`,
   `ENCRYPTION_KEY` üçün `openssl rand -base64 32`.
2. Web image-i API ünvanı ilə yığın:
   `docker build -f apps/web/Dockerfile --build-arg API_URL=http://api:4000 .`
3. İndeksləri ayrıca yaratmaq lazım deyil: API image-i hər başlanğıcda əvvəlcə `dist/db-indexes.js`-i işlədir.
   Skript heç nə silmir, koddan çıxmış indeksləri yalnız loqa yazır.
4. API-ni işə salın, `/readyz` cavab verəndən sonra trafiki yönəldin. `SIGTERM`-də bağlantılar
   səliqə ilə bağlanır (10 saniyə).
5. **Sentry (istəyə bağlı):** API üçün `SENTRY_DSN`, web üçün build zamanı
   `--build-arg NEXT_PUBLIC_SENTRY_DSN=...`. Boş qalsa, heç nə göndərilmir.
6. Ehtiyat nüsxə: MongoDB (şəkillər də oradadır) və `ENCRYPTION_KEY`.

## Production-dan əvvəl

- **Ayrıca baza.** Sistemə öz bazasını verin (`MONGODB_URI`-dəki baza adı). Başqa tətbiqin bazası
  ilə paylaşmayın: kolleksiya adları (`users`, `orders`, `payments`) üst-üstə düşə bilər.
- **IP və proxy.** Web-in qarşısında `X-Forwarded-For`-u özü yazan edge (Vercel, nginx) olmalı və
  `TRUST_PROXY` ona uyğun qoyulmalıdır (edge → Next.js → API üçün `1`, Vercel → Render üçün `2`). `0` qalsa, bütün
  istifadəçilər bir IP limitini bölüşür. Edge olmadan `1` qoyulsa, limitdən saxta IP ilə yayınmaq olur.
- **API** internetə yalnız web-in müraciəti üçün açıq olmalıdır.
- **MongoDB və Redis** parol və TLS ilə qorunmalıdır. Compose faylı yalnız lokal iş üçündür.
- **`ENCRYPTION_KEY`** itərsə, 2FA və ödəniş açarları bərpa olunmur: ehtiyat nüsxəsini saxlayın.
- **İndekslər** production-da avtomatik yaranmır: `db:indexes` deploy addımıdır.
- **E-poçt** provayderi qoşulmayıb, parol bərpası işləmir.
- **Hüquqi mətnlər** ([apps/web/lib/legal](apps/web/lib/legal)): hüquqşünas yoxlamalı,
  `[MÖTƏRİZƏDƏKİ]` yerlər doldurulmalı və şablon xəbərdarlığı (`legal.draft`) silinməlidir.

## Kod yazanlar üçün qaydalar

- **Tenant izolyasiyası.** Məkan məlumatına `forVenue(Model, tenantId(req))` ilə müraciət edin.
  Məkanlararası axtarış (məsələn, QR token) üçün `crossTenant: true` açıq yazılmalıdır.
- **İcazələr.** Hər admin marşrutunda `authorize('...')` olmalıdır.
- **Pul** yalnız qəpiklə tam ədəddir və serverdə hesablanır.
- **Dəyişdirici sorğular** `X-CSRF-Token` başlığı tələb edir, dəyər `qp_csrf` cookie-sindən götürülür.
- **`super_admin`** məkanı `X-Venue-Id` başlığı ilə seçir. Digər rollarda bu başlıq nəzərə alınmır.
- **Secret-lər** heç vaxt koda və ya commit-ə düşmür, yalnız `.env`-də və hostinqin ayarlarında saxlanılır.
- **Commit-lər** [Conventional Commits](https://www.conventionalcommits.org) formatındadır
  (`feat:`, `fix:` ...), commitlint yoxlayır.
