# QR Pay Menu

Coffee shop, kafe və restoranlar üçün multi-tenant QR menyu və ödəniş platforması.

**Vəziyyət:** Faza 1. QR menyu, səbət, sifariş və canlı sifariş paneli işləyir (müvəqqəti dizaynla).
Ödəniş Faza 2-də, menyu və masa idarəsi Faza 3-dədir.

## Qurulum

Lazımdır: Docker və pnpm 12 (`npm i -g pnpm`). Node 24-ü pnpm layihə üçün özü yükləyir.

```bash
pnpm install
cp .env.example .env    # JWT_SECRET, CSRF_SECRET və ENCRYPTION_KEY doldurulmalıdır
pnpm infra:up           # MongoDB (replica set) və Redis
pnpm seed               # demo məkan və istifadəçilər, parol ekrana yazılır
pnpm dev                # web: http://localhost:3000, API: http://localhost:4000
pnpm qr                 # masaların QR kodları: qr-codes/demo-coffee/index.html
```

- **Müştəri:** QR kodu eyni Wi-Fi-dakı telefonla skan edin. Kompüterin lokal IP-si dəyişsə, `pnpm qr`
  əmrini təkrarlayın. Real sayt üçün: `pnpm qr --url=https://menu.example.com --venue=slug`.
- **İşçi paneli:** http://localhost:3000/admin

Demo istifadəçilər: `admin@demo.test`, `owner@demo.test`, `manager@demo.test`, `staff@demo.test`.
`pnpm seed --reset` demo məkanı **bütün məlumatı ilə birgə** silib yenidən yaradır, QR kodlar da
dəyişir. Baza lokal deyilsə, `seed` yalnız `--remote` ilə işləyir.

## Əmrlər

| Əmr                                       | Nə edir                                   |
| ----------------------------------------- | ----------------------------------------- |
| `pnpm test`                               | Testlər. Əvvəlcə `pnpm infra:up` lazımdır |
| `pnpm lint`, `pnpm typecheck`             | Kod yoxlaması                             |
| `pnpm build`                              | Production build                          |
| `docker compose --profile app up --build` | Bütün sistemi konteynerlərdə işə salır    |

Testlər ayrıca `qrpay_test` bazasından və Redis-in 15 nömrəli bazasından istifadə edir.

## Struktur

- `packages/shared`: rollar, icazələr, state machine, pul hesabı, Zod sxemləri
- `apps/api`: Express API
- `apps/web`: Next.js. `/api` sorğularını API-yə ötürür, ona görə brauzer yalnız bir domenlə işləyir

## Təhlükəsizlik qaydaları

- **Tenant izolyasiyası.** Məkan məlumatına `forVenue(Model, tenantId(req))` ilə müraciət edin.
  `venueId` filteri olmayan query xəta verir. Məkanlararası axtarış (məsələn, QR token) üçün
  `crossTenant: true` açıq yazılmalıdır.
- **İcazələr.** Hər admin route-da `authorize('...')` olmalıdır.
- **Pul** yalnız qəpiklə integer-dir və serverdə hesablanır.
- **Dəyişdirici sorğular** `X-CSRF-Token` başlığı tələb edir. Dəyər `qp_csrf` cookie-sindən götürülür.
- **`super_admin`** məkanı `X-Venue-Id` başlığı ilə seçir. Digər rollarda bu başlıq nəzərə alınmır.

## Production-dan əvvəl

- Web-in qarşısında `X-Forwarded-For` başlığını özü yazan edge proxy olmalı və `TRUST_PROXY`
  ona uyğun qoyulmalıdır (edge → Next.js → API üçün `1`). `0` qalsa, bütün istifadəçilər bir IP
  limitini bölüşür. Edge olmadan `1` qoyulsa, limitdən saxta IP ilə yayınmaq olur.
- API internetə birbaşa açıq olmamalıdır, ona yalnız web müraciət etməlidir.
- MongoDB və Redis parol və TLS ilə qorunmalıdır. Compose faylı yalnız lokal iş üçündür.
- `ENCRYPTION_KEY` ehtiyat nüsxə ilə saxlanmalıdır. İtərsə, 2FA və ödəniş açarları bərpa olunmur.
- Production-da indekslər avtomatik yaranmır, deploy addımında yaradılmalıdır.
- E-poçt provayderi hələ qoşulmayıb, parol bərpası linki yalnız development loquna yazılır.
