# QR Pay Menu

Coffee shop, kafe və restoranlar üçün multi-tenant QR menyu və ödəniş platforması.

**Vəziyyət:** QR menyu, səbət, sifariş, canlı panel, nağd/POS ödəniş və idarəetmə (menyu, masalar, işçilər,
hesabatlar, ayarlar, audit) müvəqqəti dizaynla işləyir. Onlayn ödəniş (Faza 2) Epoint sənədlərini gözləyir.
Təhlükəsizlik yoxlaması və açıq qalan işlər: [docs/security.md](docs/security.md).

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
- **Çap üçün QR:** paneldə "Masalar və QR" (PNG, loqo ilə, çap və ya PDF).
- Wi-Fi dəyişsə, telefonun açılması üçün `pnpm dev`-i yenidən başladın.

Demo istifadəçilər: `admin@demo.test`, `owner@demo.test`, `manager@demo.test`, `staff@demo.test`.
`pnpm seed --reset` demo məkanı **bütün məlumatı ilə birgə** silib yenidən yaradır, QR kodlar da
dəyişir. Baza lokal deyilsə, `seed` yalnız `--remote` ilə işləyir.

## Əmrlər

| Əmr                                       | Nə edir                                   |
| ----------------------------------------- | ----------------------------------------- |
| `pnpm test`                               | Testlər. Əvvəlcə `pnpm infra:up` lazımdır |
| `pnpm e2e`                                | Brauzer testləri (Playwright, Chrome)     |
| `pnpm lint`, `pnpm typecheck`             | Kod yoxlaması                             |
| `pnpm build`                              | Production build                          |
| `pnpm db:indexes`                         | Baza indeksləri (deploy addımı)           |
| `docker compose --profile app up --build` | Bütün sistemi konteynerlərdə işə salır    |

Testlər ayrıca `qrpay_test` bazasından və Redis-in 15 nömrəli bazasından istifadə edir. `pnpm e2e`
production build-ini və production rejimindəki API-ni 3100/4100 portlarında, `qrpay_e2e` bazası və
Redis-in 14 nömrəli bazası ilə işə salır, ona görə dev serverə və demo məlumatına toxunmur. `.env`-i
oxumur. CI hər PR-da E2E-ni işlədir və Lighthouse ballarını job xülasəsinə yazır
(`pnpm --filter @qrpay/e2e lighthouse`).

**API sənədi:** `http://localhost:3000/api/v1/docs` (yalnız development), JSON:
`/api/v1/openapi.json`. Sənəd marşrutlardan və Zod sxemlərindən qurulur, test hər marşrutun orada
olduğunu yoxlayır: yeni marşrut `apps/api/src/openapi/document.ts`-ə yazılmalıdır.

## Struktur

- `packages/shared`: rollar, icazələr, state machine, pul hesabı, Zod sxemləri
- `apps/api`: Express API
- `apps/web`: Next.js. `/api` sorğularını API-yə ötürür, ona görə brauzer yalnız bir domenlə işləyir
- `apps/e2e`: Playwright testləri və Lighthouse ölçməsi

## Təhlükəsizlik qaydaları

- **Tenant izolyasiyası.** Məkan məlumatına `forVenue(Model, tenantId(req))` ilə müraciət edin.
  `venueId` filteri olmayan query xəta verir. Məkanlararası axtarış (məsələn, QR token) üçün
  `crossTenant: true` açıq yazılmalıdır.
- **İcazələr.** Hər admin route-da `authorize('...')` olmalıdır.
- **Pul** yalnız qəpiklə integer-dir və serverdə hesablanır.
- **Dəyişdirici sorğular** `X-CSRF-Token` başlığı tələb edir. Dəyər `qp_csrf` cookie-sindən götürülür.
- **`super_admin`** məkanı `X-Venue-Id` başlığı ilə seçir. Digər rollarda bu başlıq nəzərə alınmır.

## Deploy

Hər iki tətbiq Docker image-dir (`apps/api/Dockerfile`, `apps/web/Dockerfile`).

1. `.env`-dəki dəyərlərlə yanaşı `NODE_ENV=production`, real `WEB_ORIGINS` (məsələn,
   `https://menu.example.com`), parollu və TLS-li `MONGODB_URI` və `REDIS_URL` qoyun.
   Secret-ləri `openssl rand -base64 48` ilə yaradın, `ENCRYPTION_KEY` üçün `openssl rand -base64 32`.
2. Web image-i API ünvanı ilə yığın: `docker build -f apps/web/Dockerfile --build-arg API_URL=http://api:4000 .`
   Rewrites build zamanı yazılır, ünvan dəyişsə, image yenidən yığılmalıdır.
3. Yeni versiya trafik almazdan əvvəl indeksləri yaradın, eyni API image-i ilə:
   `docker run --rm --env-file .env <api-image> node dist/db-indexes.js`. Skript heç nə silmir,
   koddan çıxmış indeksləri yalnız loqa yazır.
4. API-ni işə salın və `/readyz` cavab verəndən sonra trafiki yönəldin. `SIGTERM`-də bağlantılar
   səliqə ilə bağlanır (10 saniyə).
5. **Sentry (istəyə bağlı):** API üçün `SENTRY_DSN`, web üçün build zamanı
   `--build-arg NEXT_PUBLIC_SENTRY_DSN=...`. Boş qalsa, heç nə göndərilmir. Web xətalarının stack
   trace-i source map yüklənmədən sıxılmış kodu göstərir.
6. Ehtiyat nüsxə: MongoDB, `UPLOAD_DIR` qovluğu və `ENCRYPTION_KEY`.

## Production-dan əvvəl

- Web-in qarşısında `X-Forwarded-For` başlığını özü yazan edge proxy olmalı və `TRUST_PROXY`
  ona uyğun qoyulmalıdır (edge → Next.js → API üçün `1`). `0` qalsa, bütün istifadəçilər bir IP
  limitini bölüşür. Edge olmadan `1` qoyulsa, limitdən saxta IP ilə yayınmaq olur.
- API internetə birbaşa açıq olmamalıdır, ona yalnız web müraciət etməlidir.
- MongoDB və Redis parol və TLS ilə qorunmalıdır. Compose faylı yalnız lokal iş üçündür.
- `ENCRYPTION_KEY` ehtiyat nüsxə ilə saxlanmalıdır. İtərsə, 2FA və ödəniş açarları bərpa olunmur.
- Production-da indekslər avtomatik yaranmır: `db:indexes` deploy addımıdır (yuxarıda 3-cü bənd).
- E-poçt provayderi hələ qoşulmayıb, parol bərpası linki yalnız development loquna yazılır.
- Yüklənən şəkillər `UPLOAD_DIR` qovluğundadır (compose-da `uploads` volume). Ehtiyat nüsxəsi lazımdır və
  bir neçə API nüsxəsi işləyəcəksə, qovluq ortaq olmalıdır.
- Hüquqi mətnlər (`apps/web/lib/legal`) şablondur: hüquqşünas yoxlamalı, `[MÖTƏRİZƏDƏKİ]` yerlər
  doldurulmalı və səhifədəki şablon xəbərdarlığı (`legal.draft`) silinməlidir.
