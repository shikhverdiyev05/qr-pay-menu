# Təhlükəsizlik yoxlaması (OWASP Top 10, 2021)

Faza 4-də kodun özü ilə yoxlanılıb. Hər bəndin yanında onu qoruyan kod və test göstərilib.
"Açıq" bəndlər production-dan əvvəl həll olunmalıdır.

## Vəziyyət

| #   | Risk                           | Vəziyyət | Necə qorunur                                                                                                                                                                                                                                                   |
| --- | ------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A01 | Giriş nəzarətinin pozulması    | Qorunur  | `venueId`-siz query xəta verir (`models/tenant-guard.ts`), `forVenue()`, hər admin marşrutunda `authorize()`. Socket otaqları məkana və telefon sessiyasına bağlıdır. Testlər: `tenant.test.ts`, `orders.test.ts` (başqa məkan, başqa telefon).                |
| A02 | Kriptoqrafiya xətaları         | Qorunur  | Parol argon2id, 2FA secret AES-256-GCM (kontekstə bağlı), JWT yalnız HS256. Cookie-lər `httpOnly`, `Secure`, `SameSite=Strict`. Kart məlumatı sistemə daxil olmur (maskasız nömrə DB-də rədd edilir).                                                          |
| A03 | Injection və XSS               | Qorunur  | Bütün input strict Zod sxemi ilə, `$`/`.` açarları rədd edilir, Mongoose `strictQuery: 'throw'`. CSV-də formula injection-a qarşı `'` əlavə olunur. Səhifələrdə nonce-lu CSP: E2E testi yeridilmiş `onerror` və `javascript:` linkinin bloklandığını yoxlayır. |
| A04 | Təhlükəli dizayn               | Qorunur  | Qiymət serverdə hesablanır, sifariş statusu state machine ilə, eyni sorğu iki sifariş yaratmır, ödənilməmiş sifariş bağlanmır. Ayrıca rate limit: login, sifariş, sessiya, parol bərpası.                                                                      |
| A05 | Yanlış konfiqurasiya           | Qorunur  | helmet, CORS whitelist, Origin yoxlaması, xətalarda stack trace yoxdur, env başlanğıcda yoxlanılır, `X-Powered-By` yoxdur, `Permissions-Policy`, `frame-ancestors 'none'`.                                                                                     |
| A06 | Köhnə və zəif komponentlər     | Qorunur  | CI-da `pnpm audit --prod`, Dependabot, `--frozen-lockfile`, build skriptlərinə yalnız `allowBuilds` siyahısı ilə icazə (telemetriya bloklanıb).                                                                                                                |
| A07 | Autentifikasiya xətaları       | Qorunur  | 5 uğursuz cəhddən sonra 15 dəqiqəlik kilid (səhv 2FA kodu da sayılır), owner və super_admin üçün məcburi 2FA, 15 dəqiqəlik access token, refresh rotation və təkrar istifadədə sessiyanın ləğvi, birdəfəlik 30 dəqiqəlik bərpa linki. Test: `auth.test.ts`.    |
| A08 | Proqram və məlumat bütövlüyü   | Qismən   | Lockfile və CI var. **Açıq:** Epoint callback imzasının yoxlanması və idempotentlik (Faza 2).                                                                                                                                                                  |
| A09 | Loq və monitorinq çatışmazlığı | Qorunur  | pino (parol, token, e-poçt gizlədilir; cookie, başlıq və query yazılmır), append-only audit log, Sentry (cookie, başlıq, body, query və istifadəçi göndərilmir, URL-dən tokenlər silinir). Test: `monitoring.test.ts`.                                         |
| A10 | SSRF                           | Qorunur  | Server istifadəçinin verdiyi URL-ə sorğu göndərmir. Şəkillər fayl kimi gəlir, sharp ilə yenidən kodlanır, adı təsadüfidir.                                                                                                                                     |

## Production-dan əvvəl açıq qalanlar

1. **Epoint (Faza 2):** callback imzası, idempotentlik, ayrıca rate limit, CSP-yə ödəniş domenlərinin
   əlavəsi, `Cross-Origin-Opener-Policy` qərarı (ödəniş pəncərələrini sındıra bilər, ona görə hələ yoxdur).
2. **Şəkil saxlanması:** master prompt S3/Cloudinary deyir, indi MongoDB-dədir (`images`). Bütün
   API nüsxələri eyni şəkilləri verir və bazanın ehtiyat nüsxəsinə daxildir. Trafik artsa, CDN-ə keçmək olar.
3. **E-poçt provayderi** yoxdur: parol bərpası linki yalnız development loquna yazılır.
4. **İnfrastruktur:** MongoDB və Redis parol və TLS ilə, API internetə bağlı deyil, edge proxy və
   `TRUST_PROXY`, `ENCRYPTION_KEY`-in ehtiyat nüsxəsi (README, "Deploy").
5. **Atlas parolu** bu layihənin söhbətində göründü: dəyişdirilməlidir.
6. **Hüquqi mətnlər** şablondur: hüquqşünas yoxlamalıdır.

## Yoxlamaq üçün

```bash
pnpm test     # API, shared və web testləri (əvvəlcə pnpm infra:up)
pnpm e2e      # brauzer testləri, CSP pozuntusu olsa test qırılır
pnpm audit --prod
```
