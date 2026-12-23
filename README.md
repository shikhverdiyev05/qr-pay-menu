<div align="center">

# ☕ QR Pay Menu

### Masada QR menyu, sifariş və ödəniş: kafe, coffee shop və restoranlar üçün

Müştəri masadakı QR kodu skan edir, menyuya baxır, sifariş verir və ödəyir.<br>
Tətbiq yükləmək, qeydiyyat və ofisiant gözləmək lazım deyil.

[![CI](https://github.com/shikhverdiyev05/qr-pay-menu/actions/workflows/ci.yml/badge.svg)](https://github.com/shikhverdiyev05/qr-pay-menu/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Languages](https://img.shields.io/badge/dil-AZ%20%C2%B7%20EN%20%C2%B7%20RU-9A582D)

**[🌐 Canlı demo](https://qr-pay-menu.vercel.app)** ·
**[📸 Ekran şəkilləri](#-ekran-şəkilləri)** ·
**[🚀 Deploy](#-deploy-vercel--render--mongodb-atlas)** ·
**[🛠 Texniki sənəd](docs/DEVELOPMENT.md)**

<br>

<img src="docs/screenshots/menu-light.jpg" width="250" alt="Müştəri menyusu, açıq rejim">&nbsp;&nbsp;
<img src="docs/screenshots/item-sheet.jpg" width="250" alt="Məhsul seçimləri">&nbsp;&nbsp;
<img src="docs/screenshots/menu-dark.jpg" width="250" alt="Müştəri menyusu, tünd rejim">

</div>

---

## ✨ Niyə QR Pay Menu?

| Məkan sahibi üçün                                                      | Müştəri üçün                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 🧾 Sifariş birbaşa paneldə görünür, səs siqnalı ilə: səhv yazılmır     | 📱 Kamera ilə skan, menyu dərhal açılır: tətbiq və qeydiyyat yox |
| 🏃 Ofisiant sifariş yazmağa yox, xidmətə vaxt sərf edir                | 🖼 Şəkilli menyu, təsvir, allergenlər, ölçü və əlavələr           |
| 📊 Satış, orta çek, sıx saatlar, ən çox satılanlar: hamısı bir ekranda | 🌍 Azərbaycan, ingilis və rus dilləri                            |
| ✏️ Menyu, qiymət və stok bir kliklə dəyişir, çap xərci yoxdur          | ⏱ Sifarişin statusu canlı yenilənir: qəbul edildi, hazırdır      |
| 🏢 Bir sistem istənilən sayda filial və ya məkana xidmət edir          | 💳 Nağd, POS terminal və ya onlayn ödəniş, istədiyi kimi         |

## 🔄 Necə işləyir

```mermaid
flowchart LR
    A["📱 Müştəri<br>QR kodu skan edir"] --> B["🍰 Menyudan seçir<br>səbətə atır"]
    B --> C{"💳 Ödəniş üsulu"}
    C -- "Onlayn" --> D["Əvvəlcə ödəyir<br>(bank səhifəsi)"]
    C -- "POS / nağd" --> E["Sifariş dərhal<br>mətbəxə gedir"]
    D --> E
    E --> F["👩‍🍳 Panel: təsdiq,<br>hazırlanır, hazırdır"]
    F --> G["☕ Masaya verilir,<br>müştəri canlı izləyir"]
```

| Ödəniş üsulu  | Müştəri nə vaxt ödəyir                   | Sifariş mətbəxə nə vaxt düşür |
| ------------- | ---------------------------------------- | ----------------------------- |
| Onlayn (kart) | Sifarişdən **əvvəl**, bankın səhifəsində | Ödəniş təsdiqlənəndən sonra   |
| POS terminal  | Yeməkdən **sonra**, ofisiantın terminalı | Dərhal                        |
| Nağd          | Yeməkdən **sonra**                       | Dərhal                        |

## 📸 Ekran şəkilləri

### Müştəri: telefonda, açıq və tünd rejim

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/menu-light.jpg" width="230" alt="Menyu"><br><sub>Kateqoriyalar, alt kateqoriyalar, şəkilli kartlar</sub></td>
    <td align="center"><img src="docs/screenshots/item-sheet.jpg" width="230" alt="Məhsul"><br><sub>Ölçü, süd və əlavələr qiyməti ilə</sub></td>
    <td align="center"><img src="docs/screenshots/cart.jpg" width="230" alt="Səbət"><br><sub>Səbət, xidmət haqqı, ödəniş üsulu</sub></td>
    <td align="center"><img src="docs/screenshots/menu-dark.jpg" width="230" alt="Tünd rejim"><br><sub>Tünd rejim bir düymə ilə</sub></td>
  </tr>
</table>

<img src="docs/screenshots/menu-desktop.jpg" alt="Kompüterdə menyu">

### İdarəetmə paneli

**Canlı sifariş lövhəsi:** yeni sifariş səs siqnalı ilə gəlir, hər kart bir kliklə növbəti mərhələyə keçir.

<img src="docs/screenshots/admin-orders.jpg" alt="Sifariş lövhəsi">

**Statistika:** satış, sifariş sayı, orta çek və əvvəlki dövrlə müqayisə, saatlara görə yük, ən çox
satılan məhsullar və ən gəlirli masalar. CSV ilə Excel-ə ixrac.

<table>
  <tr>
    <td><img src="docs/screenshots/admin-stats-light.jpg" alt="Statistika, açıq rejim"></td>
    <td><img src="docs/screenshots/admin-stats-dark.jpg" alt="Statistika, tünd rejim"></td>
  </tr>
</table>

**Platforma:** bütün məkanların ümumi satışı və müqayisəsi (platforma admini üçün).
**Menyu redaktoru:** kateqoriya, alt kateqoriya, şəkil, qiymət, stok və seçimlər.

<table>
  <tr>
    <td><img src="docs/screenshots/admin-platform.jpg" alt="Platforma statistikası"></td>
    <td><img src="docs/screenshots/admin-menu.jpg" alt="Menyu redaktoru"></td>
  </tr>
</table>

<sub>Statistika ekranlarındakı rəqəmlər demo məlumatdır.</sub>

## 🧩 İmkanlar

<table>
<tr><td valign="top" width="50%">

**📱 Müştəri tətbiqi**

- QR ilə həmin masanın menyusu açılır
- Kateqoriya və alt kateqoriyalar, axtarış
- Şəkil, təsvir, allergenlər
- Ölçü, süd növü, əlavələr və onların qiyməti
- Səbət, sifarişə qeyd, xidmət haqqı
- Sifarişin canlı statusu
- 3 dil, açıq və tünd rejim

</td><td valign="top" width="50%">

**🧑‍💼 İdarəetmə paneli**

- Canlı sifariş lövhəsi, səs siqnalı
- Nağd və POS ödənişinin qeydi
- Menyu redaktoru, şəkil yükləmə
- Masalar və çap üçün QR kodlar (loqo ilə)
- İşçilər və rollar, audit jurnalı
- Statistika, əvvəlki dövrlə müqayisə, CSV
- Platforma: çoxlu məkan, ümumi statistika

</td></tr>
</table>

**Rollar**

| Rol              | Nə edə bilər                                                                 |
| ---------------- | ---------------------------------------------------------------------------- |
| İşçi             | Sifarişləri görür, statusunu dəyişir, nağd və POS ödənişini qeyd edir        |
| Menecer          | Üstəlik menyu, masalar və QR kodlar, sifariş ləğvi, statistika               |
| Sahib            | Üstəlik işçilər, məkan və ödəniş ayarları, pulun qaytarılması, audit jurnalı |
| Platforma admini | Məkan yaradır, bütün məkanların statistikasına baxır                         |

## 🔒 Təhlükəsizlik

- **Kart məlumatı sistemdən keçmir.** Onlayn ödəniş tam bankın səhifəsində olur, ödənişi yalnız
  bankın imzalı cavabı təsdiqləyir.
- **Hər məkanın məlumatı ayrıdır.** Məkan filteri olmayan baza sorğusu xəta verir.
- **Sahib və platforma admini üçün iki faktorlu giriş** (Google Authenticator və s.).
- Parollar argon2 ilə, 5 uğursuz cəhddən sonra blok, CSRF qoruması, hər səhifəyə ayrı CSP nonce.
- Vacib əməliyyatlar dəyişdirilə bilməyən audit jurnalına yazılır.
- OWASP Top 10 yoxlaması: [docs/security.md](docs/security.md).

## 🏗 Arxitektura

```mermaid
flowchart LR
    U["📱 Telefon / brauzer"] -->|"https"| W["▲ Vercel<br>Next.js 16 (apps/web)"]
    W -->|"/api/* və Socket.IO<br>(rewrite, eyni domen)"| A["🐳 Render<br>Express 5 API (apps/api)"]
    A --> M[("🍃 MongoDB Atlas<br>məlumat və şəkillər")]
    A --> R[("⚡ Render Key Value<br>Redis")]
```

- Brauzer yalnız sayt domeni ilə danışır, API sorğuları Vercel-dən keçir. Ona görə cookie-lər
  `SameSite=Strict` qalır və CORS lazım olmur.
- Canlı yeniləmələr Socket.IO ilə gəlir. Bir neçə API nüsxəsi işləsə, hadisələr Redis vasitəsilə
  hamısına çatır.
- Şəkillər MongoDB-də saxlanılır, ayrıca fayl yaddaşı lazım deyil.

| Hissə   | Texnologiya                                                                          |
| ------- | ------------------------------------------------------------------------------------ |
| Web     | Next.js 16, React, Tailwind CSS 4, next-intl, TanStack Query, Zustand                |
| API     | Node 24, Express 5, Mongoose 9, Zod 4, Socket.IO, ioredis, jose (JWT), argon2, sharp |
| Baza    | MongoDB, Redis                                                                       |
| Testlər | Vitest, Supertest, Playwright, Lighthouse                                            |
| Alətlər | pnpm workspaces, TypeScript, ESLint, Prettier, Husky, GitHub Actions                 |

## 🚀 Deploy: Vercel + Render + MongoDB Atlas

Bütün hissələr pulsuz planlarda işləyir. Canlı demo da belə qurulub.

| Hissə | Harada                          | Niyə                                                        |
| ----- | ------------------------------- | ----------------------------------------------------------- |
| Sayt  | **Vercel** (`apps/web`)         | Next.js üçün ən sadə hostinq, avtomatik HTTPS               |
| API   | **Render**, Docker (`apps/api`) | Daim işləyən server lazımdır: Socket.IO və Redis bağlantısı |
| Redis | **Render Key Value**            | API ilə birgə yaranır, yalnız Render-in daxili şəbəkəsində  |
| Baza  | **MongoDB Atlas**               | Pulsuz M0 klaster kifayətdir                                |

### Avtomatik deploy (CI/CD)

```mermaid
flowchart LR
    P["Pull request"] --> C["GitHub Actions:<br>lint, typecheck, test,<br>build, E2E, Docker"]
    C -->|"hamısı keçdi"| M["main-ə birləşmə"]
    M --> V["▲ Vercel: saytı<br>yenidən qurur"]
    M --> R["🐳 Render: yoxlamalar<br>keçəndən sonra API-ni qurur"]
```

Render `autoDeployTrigger: checksPass` ilə işləyir: `main`-dəki commit-in yoxlamalarından biri
uğursuz olsa, yeni versiya çıxmır və köhnəsi işləməyə davam edir.

### 1️⃣ MongoDB Atlas

1. **Database Access:** bu sistem üçün ayrıca istifadəçi yaradın, hüququ yalnız sistemin bazasına
   (`qrpaymenu_db`) `readWrite` olsun.
2. **Network Access:** `0.0.0.0/0` əlavə edin. Render-in pulsuz planının sabit IP-si yoxdur, bazanı
   güclü parol qoruyur.
3. Bağlantı sətrini baza adı ilə hazırlayın:
   ```text
   mongodb+srv://<istifadəçi>:<parol>@<klaster>/qrpaymenu_db?retryWrites=true&w=majority
   ```
   Parolda `@ : / ? # %` kimi simvollar varsa, URL-kodlanmalıdır (məsələn `@` → `%40`).

### 2️⃣ Render: API və Redis

Hər şey [render.yaml](render.yaml)-dadır: Docker image, sağlamlıq yoxlaması (`/readyz`), Redis,
avtomatik yaradılan secret-lər, başlanğıcda indekslərin qurulması.

1. Render → **New → Blueprint** → bu repozitoriya. Render `qrpay-api` və `qrpay-redis` servislərini
   göstərir.
2. Soruşulan dəyərlər:
   - `MONGODB_URI`: yuxarıdakı sətir;
   - `WEB_ORIGINS`: Vercel ünvanı hələ yoxdursa `https://example.com`, sonra dəyişəcəksiniz;
   - `SENTRY_DSN`, `SMTP_URL`, `MAIL_FROM`: boş qala bilər.
3. **Apply.** Bitəndə `https://<servis>.onrender.com/readyz` `"status":"ready"` qaytarmalıdır.
4. `qrpay-api` → **Environment**-dən `ENCRYPTION_KEY`-i etibarlı yerdə saxlayın: itsə, 2FA açarları
   oxunmur.

### 3️⃣ Vercel: sayt

1. Vercel → **Add New → Project** → bu repozitoriya. **Root Directory:** `apps/web`. Qalan ayarlar
   [apps/web/vercel.json](apps/web/vercel.json)-dadır.
2. **Environment Variables:**
   - `API_URL` = `https://<servis>.onrender.com`
   - `ENABLE_EXPERIMENTAL_COREPACK` = `1`
3. **Deploy.**
4. Render-də `WEB_ORIGINS`-i Vercel ünvanı ilə əvəz edin, məsələn `https://qr-pay-menu.vercel.app`
   (sonunda `/` olmadan), **Save, rebuild, and deploy**.

### 4️⃣ Məlumat və QR kodlar

`MONGODB_URI` Atlas-dakı bazanı göstərəndə kompüterinizdən:

```bash
pnpm seed --remote                                           # demo məkan, işçilər, 10 masa, 50 məhsul
pnpm qr --url=https://qr-pay-menu.vercel.app --venue=demo-coffee   # çap üçün QR kodlar
```

QR kodlar `qr-codes/<məkan>/index.html` faylında çapa hazır olur.

### ✅ Yoxlama

- [ ] `/readyz` → `ready` (baza və Redis qoşulub)
- [ ] Telefonla QR → menyu → səbət → sifariş
- [ ] Panelə giriş, lövhədə **Canlı** yazısı və yeni sifarişin səs siqnalı
- [ ] Sahib hesabı ilk girişdə 2FA quraşdırmasını istəyir

### 🧯 Tez-tez rast gəlinən xətalar

| Loqda / ekranda                             | Səbəb                                                  | Həll                                                                                     |
| ------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `bad auth : authentication failed`          | `MONGODB_URI`-də istifadəçi və ya parol səhvdir        | Atlas-dakı real parolu yazın, `<db_password>` yer tutucusu qalmasın, simvolları kodlayın |
| `Server selection timed out`                | Atlas Render-ə icazə vermir                            | Network Access → `0.0.0.0/0`                                                             |
| `Invalid environment: ...`                  | Mühit dəyişəni boşdur və ya formatı səhvdir            | Loqdakı adı Render → Environment-də düzəldin                                             |
| `ORIGIN_NOT_ALLOWED`, girişdə və QR-da xəta | `WEB_ORIGINS` sayt ünvanı ilə üst-üstə düşmür          | Ünvanı dəqiq yazın: `https://...vercel.app`, sonunda `/` olmadan                         |
| `<servis>.onrender.com` 404 verir           | Ad tutulub, Render sonuna şəkilçi əlavə edib           | Ünvanı servis səhifəsinin yuxarısından götürün (`qrpay-api-xxxx`)                        |
| Konsolda `WebSocket connection ... failed`  | Vercel WebSocket ötürmür                               | Problem deyil: Socket.IO polling-ə keçir, canlı yeniləmə işləyir                         |
| Parol bərpası məktubu gəlmir                | Render-in pulsuz planı SMTP portlarını bağlayır        | Ödənişli plan və ya HTTP API ilə işləyən e-poçt xidməti. O vaxta qədər link loqa yazılır |
| İlk sorğu ~1 dəqiqə çəkir                   | Pulsuz Render servisi 15 dəqiqə sorğu gəlməyəndə yatır | Real istifadə üçün Starter planı                                                         |

Docker ilə öz serverinizdə qurmaq və production-dan əvvəlki yoxlama siyahısı:
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#docker-ilə-öz-serverində-hər-iki-hissə-bir-serverdə).

## 💻 Lokal işə salma

Lazımdır: **Docker** və **pnpm** (`npm i -g pnpm`).

```bash
pnpm install
cp .env.example .env    # JWT_SECRET, CSRF_SECRET və ENCRYPTION_KEY doldurun
pnpm infra:up           # MongoDB və Redis, Docker-də
pnpm seed               # demo məkan, şəkilli menyu və istifadəçilər
pnpm dev                # sayt: http://localhost:3000, API: http://localhost:4000
pnpm qr                 # masaların QR kodları: qr-codes/demo-coffee/index.html
```

Fayl strukturu, əmrlər, testlər və kod qaydaları: **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**.

## 🗺 Yol xəritəsi

- [x] QR menyu, səbət, sifariş, canlı panel, nağd və POS ödəniş
- [x] Menyu redaktoru, alt kateqoriyalar, masalar və QR, işçilər, audit
- [x] Statistika, platforma statistikası, açıq və tünd rejim
- [x] Vercel + Render deploy, CI/CD
- [x] Onlayn ödəniş axını (test bankı ilə), ləğv ediləndə avtomatik geri qaytarma
- [ ] Epoint ilə real onlayn ödəniş, Apple Pay və Google Pay
- [ ] Kafenin rəsmi saytı: ana səhifə, menyu və qiymətlər, ünvan, masa rezervasiyası
- [ ] E-poçt bildirişləri (HTTP API ilə)

## 🤝 Əlaqə

Məkanınızda sınamaq, demo panelə baxmaq və ya əməkdaşlıq üçün
[GitHub-da issue açın](https://github.com/shikhverdiyev05/qr-pay-menu/issues) və ya
[profil](https://github.com/shikhverdiyev05) vasitəsilə yazın.

---

<details>
<summary>🇬🇧 <b>English summary</b></summary>

<br>

**QR Pay Menu** is a multi-tenant QR menu, ordering and payment platform for cafés, coffee shops
and restaurants. Guests scan the QR code on their table, browse a photo menu in Azerbaijani,
English or Russian, choose sizes and extras, and order without installing an app. Staff get a live
order board with sound alerts; owners manage the menu, tables, QR codes, staff and see sales
statistics with period-over-period comparison. Online card payments are taken before the order
reaches the kitchen; POS and cash are paid after the meal.

Stack: Next.js 16, Express 5, MongoDB, Redis, Socket.IO, TypeScript. Deployed on Vercel (web) and
Render (API) with CI/CD through GitHub Actions. Live demo: <https://qr-pay-menu.vercel.app>.

</details>
