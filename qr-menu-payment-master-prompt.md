# QR Menyu və QR Ödəniş Sistemi: Master Prompt

> Bu promptu olduğu kimi AI kod köməkçisinə (Claude Code, Cursor və s.) yapışdır. Mötərizədəki `[...]` yerləri öz məlumatlarınla doldur.

---

## 1. Rol

Sən senior full-stack mühəndis, ödəniş sistemləri üzrə təhlükəsizlik mütəxəssisi və UI/UX dizaynersən. Məqsədin coffee shop, kafe və restoranlar üçün **production səviyyəli, multi-tenant QR menyu və QR ödəniş platforması** qurmaqdır. Kod təmiz, tipli (TypeScript strict), test olunmuş və sənədləşdirilmiş olmalıdır. Ödəniş olduğu üçün **təhlükəsizlik hər qərarda birinci prioritetdir**.

## 2. Məhsulun qısa təsviri

1. Müştəri masadakı QR kodu skan edir və həmin məkanın, həmin masanın menyusunu açır (tətbiq yükləmədən, qeydiyyatsız).
2. Menyunu kateqoriyalar üzrə görür, məhsul detalına baxır (şəkil, təsvir, qiymət, allergenlər, ölçü/əlavə seçimləri).
3. Məhsulları səbətə əlavə edir, sayını dəyişir, qeyd yazır ("şəkərsiz" və s.) və sifarişi göndərir.
4. Sifariş real vaxtda məkanın **sifariş panelinə** düşür (səs + vizual bildiriş). İşçi sifarişi təsdiqləyir və ya səbəb göstərərək rədd edir.
5. Təsdiqdən sonra müştərinin ekranında "Ödə" düyməsi aktiv olur. Müştəri **eyni səhifədə** Epoint (kart), Apple Pay və ya Google Pay ilə ödəyir.
6. Ödəniş nəticəsi bankdan gələn server callback-i ilə təsdiqlənir, sifarişin statusu yenilənir, panelə və müştəriyə real vaxtda ötürülür.
7. Müştəri sifarişin statusunu izləyir (Təsdiqləndi → Hazırlanır → Hazırdır → Təqdim olundu) və elektron qəbz alır.

## 3. Texnologiya steki

**Frontend (iki tətbiq və ya bir tətbiqdə iki zona: müştəri və admin paneli)**
- Next.js (App Router, ən son stabil versiya) + TypeScript (strict)
- Tailwind CSS + shadcn/ui, ikonlar üçün lucide-react, animasiya üçün Framer Motion
- Server state: TanStack Query; səbət üçün Zustand (localStorage persist)
- Formalar: React Hook Form + Zod
- Real vaxt: Socket.IO client
- i18n: next-intl (az default, en, ru)

**Backend**
- Node.js (LTS) + Express.js + TypeScript
- MongoDB + Mongoose (replica set, ödəniş/sifariş yeniləmələri üçün transaction)
- Zod ilə bütün input validasiyası
- Socket.IO (Redis adapter ilə, horizontal scale üçün)
- Redis: rate limiting, sessiya/refresh token blacklist, idempotency açarları, BullMQ növbəsi (callback emalı, e-mail, qəbz)
- Logging: pino (PII və kart məlumatı maskalanmış); monitorinq üçün Sentry
- Testlər: Vitest/Jest + Supertest (backend), Playwright (E2E)

**Infrastruktur**
- Monorepo (pnpm workspaces və ya Turborepo): `apps/web`, `apps/api`, `packages/shared` (ortaq Zod sxemləri və tiplər)
- Docker + docker-compose (api, web, mongo, redis)
- `.env.example`, seed skripti, README

## 4. İstifadəçi rolları və icazələr (RBAC)

| Rol | İmkanlar |
|---|---|
| `super_admin` | Bütün məkanları idarə edir, platforma ayarları, tenant yaradır |
| `owner` | Öz məkanı: menyu, masalar, işçilər, ödəniş ayarları, hesabatlar, geri qaytarma |
| `manager` | Menyu, sifarişlər, masalar, hesabatlar (ödəniş açarlarına çıxışı yoxdur) |
| `staff` (ofisiant/barista/mətbəx) | Yalnız sifariş paneli: təsdiq, rədd, status dəyişmə |
| `customer` | Anonim, masa sessiyası ilə; qeydiyyat tələb olunmur |

Hər sorğuda **tenant izolyasiyası** məcburidir: bir məkanın işçisi başqa məkanın heç bir məlumatına çata bilməz (hər query-də `venueId` filteri, middleware səviyyəsində).

## 5. Sifariş və ödəniş axını (state machine)

**Sifariş statusu:**
`pending` → `confirmed` | `rejected` → `preparing` → `ready` → `served` → `completed`; istənilən mərhələdən icazə ilə `cancelled`.

**Ödəniş statusu:**
`unpaid` → `processing` → `paid` | `failed`; `paid` → `refunded` | `partially_refunded`.

Qaydalar:
- Keçidlər yalnız icazə verilən istiqamətdə olur (server-də state machine funksiyası; etibarsız keçid 409 qaytarır).
- Ödəniş yalnız `confirmed` statusundakı sifariş üçün başlana bilər.
- **Məbləğ həmişə serverdə, DB-dəki qiymətlərdən hesablanır.** Klientdən gələn qiymət, endirim və ya cəm qəbul edilmir.
- Sifariş təsdiqlənərkən qiymətlər sifarişə snapshot kimi yazılır (sonradan menyu qiyməti dəyişsə, sifariş dəyişmir).
- Bir masada bir neçə sifariş ola bilər; "Hesabı bölmək" (split bill) faza 2-dədir, amma data modeli buna hazır olmalıdır.

## 6. Ödəniş inteqrasiyası (Epoint + Apple Pay + Google Pay)

**Ümumi memarlıq:**
- `PaymentProvider` interfeysi yarat (`createPayment`, `verifyCallback`, `getStatus`, `refund`, `reverse`). İlk implementasiya `EpointProvider`. Gələcəkdə başqa provayder (Stripe, Payriff və s.) əlavə etmək asan olmalıdır.
- Bütün ödəniş məntiqi **yalnız backend-də**. `private_key` heç vaxt frontend-ə, loqlara və ya cavablara düşmür.

**Epoint:**
- Rəsmi Epoint sənədlərini (merchant kabinetindən) əsas götür; aşağıdakılar ümumi prinsipdir, endpoint və sahə adlarını sənədlə yoxla.
- Sorğu: JSON parametrlər → base64 `data`; `signature = base64(sha1_raw(private_key + data + private_key))`.
- `order_id` olaraq unikal, təxmin edilə bilməyən payment ID istifadə et (Mongo `_id` deyil).
- `success_redirect_url` və `error_redirect_url` yalnız UX üçündür. **Ödənişin uğurlu olduğuna yalnız server-to-server callback əsasında qərar verilir.**
- Callback emalı:
  1. `signature`-ı constant-time müqayisə ilə yoxla; uyğun deyilsə 400 və təhlükəsizlik loqu.
  2. `data`-nı decode et, `order_id` ilə ödənişi tap.
  3. Məbləğ və valyutanın DB ilə eyni olduğunu yoxla.
  4. **Idempotent** ol: eyni callback bir neçə dəfə gəlsə nəticə bir dəfə tətbiq olunur (status yoxlaması + unikal `transaction` indeksi).
  5. Statusu transaction daxilində yenilə, sonra Socket.IO ilə panelə və müştəriyə göndər.
  6. Bütün xam callback-ləri (signature yoxlanandan sonra, həssas sahələr maskalanmış) `PaymentEvent` kolleksiyasında saxla.
- Callback gəlməzsə: müəyyən vaxtdan sonra `getStatus` ilə ödəniş statusunu yoxlayan background job (reconciliation).
- Refund / reverse: yalnız `owner` rolu, səbəb yazmaq məcburi, audit loqu, qismən geri qaytarma dəstəyi.

**Apple Pay və Google Pay:**
- Epoint-in Apple Pay / Google Pay dəstəyi (widget və ya token API) vasitəsilə inteqrasiya et. Bunun üçün Epoint-in hansı üsulu təklif etdiyini sənəddən yoxla.
- Apple Pay üçün domen təsdiq faylını (`/.well-known/apple-developer-merchantid-domain-association`) Next.js-də statik servis et.
- Düymələr yalnız cihaz/brauzer dəstəklədikdə göstərilsin (`ApplePaySession.canMakePayments()`, Google Pay `isReadyToPay`).
- Sandbox/test rejimi `.env` ilə idarə olunsun.

**PCI DSS:** Kart nömrəsi, CVV, son istifadə tarixi **heç vaxt** sistemimizdə emal olunmur və saxlanmır. Kart məlumatı yalnız Epoint-in səhifəsində/widget-ində daxil edilir (SAQ A səviyyəsi). Biz yalnız maskalanmış kart (`4169 **** **** 1234`), RRN və transaction ID saxlayırıq.

## 7. Təhlükəsizlik tələbləri (məcburi)

**Ümumi (OWASP Top 10 əsasında):**
- `helmet` (sıx Content-Security-Policy, HSTS, X-Frame-Options, Referrer-Policy)
- CORS yalnız whitelist domenlər üçün
- Bütün input Zod ilə validasiya; NoSQL injection-a qarşı `$` və `.` ilə başlayan açarların təmizlənməsi; Mongoose `strictQuery`
- Rate limiting (Redis ilə): login, sifariş yaratma, ödəniş başlatma, callback endpoint-ləri üçün ayrı limitlər
- Request body ölçü limiti, timeout-lar
- Xəta cavablarında stack trace və daxili məlumat yoxdur (production)
- `npm audit` / Dependabot, lock fayl, minimal dependency

**Autentifikasiya (admin panel):**
- Parollar argon2id ilə hash
- Qısa ömürlü access token (15 dəq) + refresh token rotation, `httpOnly`, `Secure`, `SameSite=Strict` cookie
- CSRF qoruması (double-submit token)
- `owner` və `super_admin` üçün 2FA (TOTP)
- Uğursuz cəhdlərdən sonra hesabın müvəqqəti kilidlənməsi
- Parol bərpası: bir dəfəlik, vaxtı bitən token

**QR və müştəri sessiyası:**
- QR kodda masa ID-si yox, **təsadüfi, təxmin edilə bilməyən token** olur (`/t/{token}`). Token ləğv edilə və yenidən yaradıla bilər.
- QR skan edildikdə qısa ömürlü masa sessiyası (signed cookie) yaradılır; sifariş yalnız aktiv sessiya ilə göndərilir.
- Spam sifarişə qarşı: sessiya/IP başına limit, məkan "bağlı" rejimində sifariş qəbul edilmir.

**Məlumat və audit:**
- Bütün həssas əməliyyatlar (login, refund, qiymət dəyişikliyi, ödəniş ayarları, işçi əlavə/silmə) `AuditLog`-a yazılır: kim, nə vaxt, hansı IP, nəyi dəyişdi.
- Secrets yalnız environment variable-da; ödəniş açarları DB-də saxlanmalı olarsa AES-256-GCM ilə şifrələnir.
- Fayl yükləmə (menyu şəkilləri): MIME və ölçü yoxlaması, yenidən encode (sharp), təsadüfi fayl adı, S3/Cloudinary-yə yükləmə.
- Fərdi məlumatlar minimum toplanır (Azərbaycan Respublikasının "Fərdi məlumatlar haqqında" Qanununa və GDPR prinsiplərinə uyğun).

## 8. Data modelləri (Mongoose)

- `Venue`: ad, slug, loqo, brend rəngləri, ünvan, iş saatları, valyuta (AZN), vergi/xidmət haqqı faizi, status, ödəniş ayarları (şifrələnmiş)
- `User`: ad, e-poçt, parol hash, rol, `venueId`, 2FA secret (şifrələnmiş), son giriş
- `Table`: `venueId`, nömrə/ad, zona, QR token, aktivdir/deyil
- `Category`: `venueId`, ad (az/en/ru), sıra, aktivdir/deyil
- `MenuItem`: `venueId`, `categoryId`, ad və təsvir (çoxdilli), qiymət (qəpiklə, integer), şəkil, allergenlər, modifikatorlar (ölçü, əlavələr), stokda var/yox, sıra
- `TableSession`: `tableId`, token, başlama/bitmə vaxtı, status
- `Order`: `venueId`, `tableId`, `sessionId`, sifariş nömrəsi, item snapshot-ları, ara cəm, xidmət haqqı, cəm, status, status tarixçəsi, müştəri qeydi, rədd səbəbi
- `Payment`: `orderId`, `venueId`, provider, provider order ID, məbləğ, valyuta, status, metod (card/apple_pay/google_pay), maskalanmış kart, transaction ID, RRN, refund-lar
- `PaymentEvent`: xam callback/webhook loqu
- `AuditLog`

Bütün pul məbləğləri **qəpiklə integer** saxlanır (float yoxdur). Lazımi indekslər (`venueId`, `status`, `createdAt`, unikal `providerTransactionId`).

## 9. API (REST, `/api/v1`)

- **Public (müştəri):** `GET /public/tables/:token` (masa + məkan), `GET /public/venues/:slug/menu`, `POST /public/orders`, `GET /public/orders/:id` (yalnız öz sessiyası), `POST /public/orders/:id/pay`, `GET /public/payments/:id/status`
- **Webhook:** `POST /webhooks/epoint` (signature yoxlaması, CSRF-dən azad, ayrıca rate limit)
- **Auth:** login, logout, refresh, 2FA, parol bərpası
- **Admin:** venues, users, categories, menu items, tables (+ QR PNG/PDF yükləmə), orders (siyahı, status dəyişmə), payments (siyahı, refund), reports, audit logs

Bütün cavablar vahid formatda: `{ success, data, error: { code, message } }`. OpenAPI (Swagger) sənədi yarat.

## 10. Səhifələr

**Müştəri tərəfi (mobile-first):**
1. QR giriş / yüklənmə ekranı (məkanın loqosu ilə)
2. Menyu: kateqoriya tabları (sticky), axtarış, məhsul kartları
3. Məhsul detalı (bottom sheet): şəkil, modifikatorlar, say, qeyd
4. Səbət
5. Sifariş təsdiqi (checkout xülasəsi)
6. Sifariş statusu (real vaxt timeline)
7. Ödəniş ekranı (Kart / Apple Pay / Google Pay)
8. **Ödəniş uğurlu** (qəbz, sifariş nömrəsi, qəbzi yüklə/göndər)
9. **Ödəniş uğursuz** (səbəb, yenidən cəhd et)
10. **Ödəniş gözlənilir** (callback gələnə qədər polling + socket)
11. **Etibarsız və ya deaktiv QR**
12. **Məkan hazırda bağlıdır**
13. **404** (səhifə tapılmadı)
14. **500 / ümumi xəta** (`error.tsx`, `global-error.tsx`)
15. **Oflayn** ekranı
16. Hüquqi səhifələr:
    - Məxfilik siyasəti (Privacy Policy)
    - İstifadə şərtləri (Terms of Service)
    - Geri qaytarma və ləğvetmə siyasəti (Refund Policy)
    - Ödəniş təhlükəsizliyi
    - Cookie siyasəti (+ cookie razılıq banneri)
    - Əlaqə / Haqqımızda

  Hüquqi mətnlər az/en/ru dillərində, Azərbaycan qanunvericiliyinə uyğun şablon kimi yazılsın, şirkət adı, VÖEN, ünvan, e-poçt üçün `[PLACEHOLDER]` qoyulsun. Ödəniş səhifəsində bu siyasətlərə keçid və "Qaydalarla razıyam" checkbox-u olsun. (Qeyd: yekun mətnlər hüquqşünas tərəfindən yoxlanmalıdır.)

**Admin paneli:**
1. Login, 2FA, parol bərpası
2. Dashboard: bugünkü satış, sifariş sayı, orta çek, ən çox satılanlar (qrafiklər)
3. **Canlı sifariş paneli** (Kanban: Yeni / Təsdiqləndi / Hazırlanır / Hazırdır / Təqdim olundu), yeni sifarişdə səs bildirişi, bir kliklə təsdiq/rədd
4. Menyu idarəsi: kateqoriya və məhsul CRUD, drag-and-drop sıralama, stok açıb-bağlama, şəkil yükləmə
5. Masalar və QR: masa yaratma, QR generasiyası (məkanın loqosu ilə), PNG/PDF çap şablonu, token yeniləmə
6. Ödənişlər və tranzaksiyalar: filtr, detal, refund
7. İşçilər və rollar
8. Məkan ayarları: brend, iş saatları, xidmət haqqı, ödəniş açarları
9. Hesabatlar (CSV/Excel export)
10. Audit loqları
11. Admin üçün də 403, 404, 500 səhifələri

## 11. Dizayn tələbləri

- Müasir, premium və minimalist görünüş (Apple, Linear, Airbnb səviyyəsində səliqə). Şablon kimi görünməsin.
- Mobile-first; müştəri tərəfi bir əllə rahat istifadə olunsun (əsas düymələr aşağıda, sticky səbət düyməsi).
- Hər məkan öz loqosunu və əsas rəngini seçə bilsin (CSS variables ilə theming).
- Light/Dark mode.
- Skeleton loading, optimistik UI, yumşaq keçid animasiyaları, səbətə əlavə edilmə animasiyası.
- Boş vəziyyətlər (empty states) üçün illüstrasiya və aydın mətn.
- Toast bildirişləri, aydın xəta mesajları (texniki jarqon olmadan).
- Əlçatanlıq: WCAG 2.1 AA, klaviatura naviqasiyası, kontrast, `aria` atributları.
- Performans: Lighthouse 90+, `next/image`, menyu səhifəsi üçün ISR/cache, şəkillər WebP/AVIF.
- Valyuta formatı: `12,50 ₼`.

## 12. Real vaxt (Socket.IO)

- Otaqlar: `venue:{venueId}` (panel), `order:{orderId}` (müştəri).
- Socket bağlantısı autentifikasiya olunur (admin üçün JWT, müştəri üçün masa sessiyası).
- Hadisələr: `order:created`, `order:status_changed`, `payment:status_changed`.
- Bağlantı qırılarsa avtomatik yenidən qoşulma və vəziyyətin yenidən yüklənməsi.

## 13. Keyfiyyət və çatdırılma

- ESLint + Prettier, Husky pre-commit, conventional commits
- Testlər: state machine, məbləğ hesablanması, signature yaradılması və yoxlanması, callback idempotentliyi, tenant izolyasiyası, RBAC (unit + integration); əsas müştəri axını E2E (Playwright)
- Seed: 1 demo məkan, 10 masa, 5 kateqoriya, 25 məhsul, demo istifadəçilər
- README: qurulum, `.env` dəyişənləri, Epoint test rejimi, deploy təlimatı
- CI (GitHub Actions): lint, type-check, test, build

## 14. İş qaydası

Layihəni fazalarla qur və **hər fazanın sonunda dayanıb mənə nəticəni göstər**:

1. **Faza 0:** Monorepo strukturu, docker-compose, ortaq tiplər, data modelləri, auth və RBAC skeleti. Qovluq strukturunu və arxitektura qərarlarını əvvəlcə qısa plan kimi təqdim et.
2. **Faza 1:** Müştəri QR menyusu, səbət, sifariş göndərmə, admin canlı sifariş paneli (təsdiq/rədd), real vaxt.
3. **Faza 2:** Epoint ödənişi, callback, uğurlu/uğursuz/gözlənilir səhifələri, refund, Apple Pay və Google Pay.
4. **Faza 3:** Admin menyu/masa/QR idarəsi, hesabatlar, hüquqi səhifələr, 404/500 və digər sistem səhifələri.
5. **Faza 4:** Təhlükəsizlik auditi (OWASP checklist ilə özünü yoxla), testlər, performans, deploy hazırlığı.

Qaydalar:
- Əmin olmadığın yerdə (xüsusən Epoint API sahələri) təxmin etmə; mənə sual ver və ya sənədə istinad et.
- Heç bir secret-i koda yazma.
- Hər faza üçün: nə edildi, necə test etmək olar, növbəti addım nədir.

İndi **Faza 0** ilə başla: əvvəlcə memarlıq planını və qovluq strukturunu göstər, mən təsdiqlədikdən sonra kod yazmağa keç.
