# QR Pay Menu: texniki sənəd

Layihənin təqdimatı və deploy bələdçisi [README](../README.md)-dədir. Bu sənəd kodla işləyənlər
üçündür: sistemin daxili işi, fayl strukturu, lokal qurulum, testlər və kod qaydaları.

## Mündəricat

- [Sistem necə işləyir](#sistem-necə-işləyir)
- [Fayl strukturu](#fayl-strukturu)
- [Lokal qurulum](#lokal-qurulum)
- [Əmrlər](#əmrlər)
- [Testlər](#testlər)
- [Docker ilə öz serverində](#docker-ilə-öz-serverində-hər-iki-hissə-bir-serverdə)
- [Production-dan əvvəl](#production-dan-əvvəl)
- [Kod yazanlar üçün qaydalar](#kod-yazanlar-üçün-qaydalar)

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

1. Hər masanın nömrəsi (adından götürülür, məkanda təkrarlanmır) və 6 simvollu təsadüfi kodu var.
   QR kod `https://<domen>/masa/<nömrə>/<kod>` ünvanına aparır. Kod olmasa, nömrəni bilən hər kəs
   kafedən kənarda başqa masanın adından sifariş verə bilərdi.
   Köhnə `https://<domen>/t/<token>` ünvanı da işləyir, çap olunmuş köhnə QR-lar etibarlı qalır.
   Nömrəsi olmayan köhnə masalar `db-indexes` (deploy addımı) zamanı avtomatik nömrə və kod alır.
2. Müştəri skan edəndə web `POST /api/v1/public/sessions` çağırır (`{number, code}` və ya
   `{token}`). API masanı yoxlayır və brauzerə
   həmin masaya bağlı `qp_table` cookie-si verir. Sonra müştəri `/menu` səhifəsinə keçir.
3. Bundan sonrakı bütün müştəri sorğuları bu cookie ilə işləyir. Müştəri başqa masanın və ya
   məkanın sifarişini görə bilməz.
4. Paneldə "QR-u yenilə" həm kodu, həm tokeni dəyişir. Çap olunmuş köhnə QR artıq işləmir.

### Kafenin saytı və rezervasiya

- Ana səhifə (`/`) bir məkanın rəsmi saytıdır: menyu və qiymətlər, haqqımızda, rezervasiya forması,
  ünvan, iş saatları və əlaqə. Hansı məkan olduğunu `NEXT_PUBLIC_SITE_VENUE` (slug, standart
  `demo-coffee`) seçir. Telefon, e-poçt, Instagram, "Haqqımızda" mətni və Google Maps linki
  Admin → Ayarlar-dan gəlir (`GET /api/v1/public/venues/:slug`).
- Rezervasiya `POST /api/v1/public/venues/:slug/reservations` ilə gəlir və `pending` olur.
  Server yoxlayır: ən tezi 30 dəqiqə, ən geci 60 gün sonra, iş saatlarında; bir telefona ən çox 3
  açıq rezervasiya; bir IP-dən saatda 5 sorğu. Vaxt məkanın saat qurşağında saxlanılır.
- Panel (`reservation:manage`: sahib, menecer, işçi): `pending → confirmed | declined | cancelled`,
  `confirmed → arrived | no_show | cancelled`. Telefonla alınan rezervasiya dərhal `confirmed` olur
  və vaxt məhdudiyyəti yoxdur. Hər status dəyişikliyi audit jurnalına yazılır.

### Kassa

- Marşrutlar `/api/v1/admin/pos` altındadır, icazə: `pos:use` (işçi, menecer, sahib). Növbə tarixçəsi
  üçün `report:read` lazımdır.
- Bir məkanda eyni anda bir növbə açıq ola bilər (baza indeksi buna zəmanət verir). Kassada satış
  üçün növbə açıq olmalıdır. Masada alınan nağd və POS ödənişləri növbə açıqdırsa, ona yazılır.
- Kassada olmalı məbləğ = əvvəlki pul + nağd satış − nağd qaytarma + qoyulan − götürülən. Bağlananda
  sayılan məbləğ və fərq saxlanılır, bağlı növbə dəyişmir.
- Ödəniş, qaytarma və növbənin bağlanması tranzaksiyadadır və növbə sənədini kilidləyir: bağlanma
  anında edilən satış itmir.
- Kassa sifarişi `source: 'pos'` ilə yaranır, dərhal `confirmed` olur və iş saatlarından asılı deyil.
  Özünlə (`tableName` boşdur) xidmət haqqı tutulmur. Qiyməti yenə server hesablayır.
- Endirim (`order:discount`: menecer, sahib) faiz və ya məbləğdir, səbəbi yazılır və audit jurnalına
  düşür. Xidmət haqqı endirimdən sonrakı məbləğdən hesablanır. Yalnız ödənilməmiş sifarişə edilir və
  sifarişin tam məbləğinə çata bilməz.
- Bölünmüş ödəniş (`method: 'split'`) bir tranzaksiyada iki ödəniş yazır: nağd və POS. Hər hissə
  ayrıca qaytarılır, hesabatda hər üsul öz məbləği ilə sayılır (`order.split`).
- Çap olunan çek **fiskal sənəd deyil**: vergi üçün e-kassa inteqrasiyası ayrıca iş tələb edir.

### Mətbəx ekranı

- Ünvan: `/admin/kitchen`, icazə: `order:update_status`. Sifariş lövhəsi ilə eyni sorğudan və eyni
  canlı kanaldan istifadə edir (`use-board.ts`), ayrıca API marşrutu yoxdur.
- Növbədə `confirmed` və `preparing` sifarişlər durur, ən köhnəsi birincidir. Vaxt sifariş təsdiqlənən
  andan sayılır.
- Hazırlanan sətirlərin işarəsi və gecikmə həddi cihazda (`localStorage`) saxlanılır: iki planşet
  bir-birinin işarələrini görmür.
- Səhvən "Hazırdır" basılıbsa, sifariş `preparing` statusuna qaytarılır.

### Anbar və reseptlər

- Marşrutlar `/api/v1/admin/stock` altındadır, icazə: `stock:manage` (menecer, sahib).
- Miqdarlar tam ədəddir: qram, millilitr və ya ədəd. Qiymət 1000 vahid üçün qəpiklə saxlanılır
  (`costPer1000`) və hər alışda orta çəkili üsulla yenilənir.
- Hər dəyişiklik `StockMovement` yazır (`purchase`, `waste`, `count`, `sale`), miqdarla eyni
  tranzaksiyada. Bu yazılar dəyişmir.
- Resept menyudan ayrı saxlanılır: qonaq onu görmür, menyu redaktəsi ona toxunmur. Seçimin resepti
  əsas reseptin üstünə gəlir, mənfi miqdar isə inqrediyenti əvəz edir.
- İnqrediyentlər sifariş `preparing` olanda bir dəfə çıxılır (`stockTakenAt`). Ondan əvvəl ləğv
  edilən sifariş heç nə işlətmir, sonra ləğv edilən isə artıq işlədib və anbara qayıtmır.
- Qalıq sıfırdan aşağı düşə bilər: satış dayanmır, fərqi sayım düzəldir.
- Sifarişin hər sətrində maya dəyəri qalır (`items.cost`), API cavablarına düşmür.

### Təchizatçılar və alış sifarişləri

- Marşrutlar `/api/v1/admin/purchasing` altındadır, icazə: `stock:manage` (menecer, sahib).
- Sifariş `ordered` vəziyyətində yazılır, sonra bir dəfə `received` və ya `cancelled` olur. Yalnız
  gözlənilən sifariş dəyişdirilə bilər.
- Qəbul bir tranzaksiyadır: anbar, orta qiymət (`applyStockChange`, əl ilə alışla eyni yol) və borc
  birlikdə dəyişir. Gələn miqdar və məbləğ sifarişdəkindən fərqli ola bilər, 0 — mal gəlməyib.
- Borc saxlanılmır, `SupplierEntry` yazılarının cəmidir (`delivery`, `payment`, `adjust`). Bu yazılar
  dəyişmir, səhv `adjust` ilə düzəldilir. Mənfi cəm avansdır.
- Təchizatçıya ödəniş mənfəət hesabatına düşmür: inqrediyentlər orada maya dəyəri ilə sayılır.
  Kassadan verilən pul növbədə ayrıca pul götürmə kimi qeyd olunur.
- `Ingredient.supplierId` malı axırıncı gətirəni saxlayır, yeni sifarişdə azalanlar buna görə seçilir.

### Xərclər və mənfəət

- Marşrutlar `/api/v1/admin/finance` altındadır, icazə: `finance:manage` (sahib, platforma admini).
  Menecer maaşları və mənfəəti görmür.
- Mənfəət = satış − inqrediyentlər − anbar itkisi − xərclər − əməkhaqqı. Satış statistikadakı ilə eynidir
  (`paidAmount`, qaytarmalar çıxılıb).
- İnqrediyentlər `items.cost` cəmidir və mətbəxin hazırladığı hər sifarişi əhatə edir, ləğv edilən
  daxil olmaqla. Alışlar xərc sayılmır, yoxsa eyni inqrediyent iki dəfə çıxılardı.
- Anbar itkisi `waste` və `count` hərəkətlərinin dəyəridir. Sayımda tapılan artıqlıq onu azaldır.
- Ayın 1-dən başlayan dövr əvvəlki ayın eyni günləri ilə müqayisə olunur (`comparedRange`), çünki
  icarə və maaş ayın müəyyən günlərinə düşür.

### Gündəlik hesabat

- Ayarlar `Venue.dailyReport`-dadır, marşrutlar `/api/v1/admin/finance/daily-report` (`finance:manage`).
- `sendDueReports` bitmiş günü (məkanın dünənini) göndərir. Server başlayanda və hər 5 dəqiqədən bir
  işləyir. Nə vaxt işlədiyi vacib deyil: `DailyReport` yazısı (`venueId` + `day` unikaldır) hesabatın
  bir dəfə getməsini təmin edir. Uğursuz cəhd 10 dəqiqədən sonra təkrarlanır, ən çoxu 5 dəfə.
- Render-in pulsuz serveri trafiksiz yatır, ona görə Vercel cron (`apps/web/vercel.json`) gecə yarısı və
  ehtiyat üçün səhər 08:00-da (Bakı) `/api/wake`-i çağırır, o da API-ni oyadır. Pulsuz Vercel cron-u
  göstərilən saatın istənilən dəqiqəsində işlədə bilər.
- Mətnlər `daily-report-text.ts`-dədir: paneldəki baxış məktubla eyni məzmunu göstərir.
- Anbar və borc günün sonuna yox, göndərilmə anına aiddir.

### Bonus proqramı

- Marşrutlar `/api/v1/admin/loyalty` altındadır. `loyalty:use` (hamı): qonağı tam nömrə ilə tapmaq,
  yazmaq, sifarişə qoşmaq. `loyalty:manage` (menecer, sahib): siyahı, qaydalar, düzəliş, silmə.
- Qonaq telefon nömrəsi ilə tanınır (`normalizePhone`) və nömrəni yalnız işçi daxil edir. SMS
  təsdiqi olmadığı üçün menyuda nömrə soruşulmur, yoxsa başqasının bonusunu xərcləmək olardı.
- Bonus endirimdən sonra, xidmət haqqından əvvəl çıxılır və sifarişin yalnız `maxSharePercent`
  hissəsini ödəyir. Qaydalar sifarişdə saxlanılır, sonrakı dəyişiklik ona təsir etmir.
- Qalıq yalnız ödənişdə dəyişir (`syncBonus`, ödənişlə eyni tranzaksiyada). Bonus bu arada başqa
  sifarişdə xərclənibsə, ödəniş `BONUS_TOO_LARGE` ilə dayanır.
- Qaytarmada qazanılan bonus geri alınır, tam qaytarmada xərclənən bonus da qonağa qayıdır. Qazanılan
  bonus artıq xərclənibsə, qalıq mənfi ola bilər.
- Ödənilmiş sifarişə sonradan qonaq qoşmaq olar: o, yalnız bonus qazanır.
- `OrderView` qonağın adını və nömrəsini daşımır, çünki onu masadakılar da görür. Silinən qonağın
  adı, nömrəsi və tarixçəsi bazadan silinir.

### İş saatları və əməkhaqqı

- Marşrutlar `/api/v1/admin/work` altındadır. `work:use` (hamı): öz gəliş-gedişi. `work:manage`
  (menecer, sahib): hamının saatları. Maaş və ödənişlər üçün `finance:manage` lazımdır.
- Heç kim öz saatını yaza bilmir: menecer işçilərinkini, sahib menecer və işçilərinkini düzəldir
  (`managedRoles`). Əl ilə yazılan hər qeyddə `editedBy` qalır və audit jurnalına düşür.
- Bir adamın eyni anda bir açıq qeydi ola bilər (baza indeksi). 16 saatdan uzun açıq qalan qeyd növbəti
  sorğuda bağlanır (`forgotten`) və düzəldilənə qədər sıfır dəqiqə sayılır.
- Gecə növbəsi başladığı günə aiddir. Əl ilə yazılanda bitmə vaxtı başlanğıcdan böyük deyilsə,
  növbəti gün sayılır. Üst-üstə düşən və gələcək vaxt qəbul olunmur.
- Maaş (`PayRate`) tarixdən başlayır və hər gün öz günündəki maaşla hesablanır (`earned`). Aylıq maaş
  ayın günlərinə bölünür və iş saatından asılı deyil. Yeni maaş həmin tarixdən sonrakıları əvəz edir.
- Mənfəətdən **hesablanmış** maaş çıxılır (`payroll`), ödənişlər (`Payout`) yox: yoxsa iki dəfə
  çıxılardı. Qalan borc = bu günə qədər hesablanan − bütün ödənişlər.
- İşçi deaktiv ediləndə açıq qeydi bağlanır və maaşı sabahdan dayanır (`endEmployment`). Yenidən
  aktiv edilən işçiyə maaş təzədən təyin olunmalıdır.

### Sifarişin həyat dövrü

```text
 onlayn:   awaiting_payment ──(ödəniş uğurlu)──► pending
 POS/nağd:                                       pending
                                                    │
                     ┌──────────── rejected ◄───────┤ (işçi rədd edir)
                     │                              ▼
                     │                          confirmed ─► preparing ─► ready ─► served ─► completed
                     │                              (istənilən mərhələdə: cancelled)
                                                    (ready ─► preparing: mətbəx geri qaytarır)
```

- Keçidlər [state-machine.ts](../packages/shared/src/state-machine.ts)-də yazılıb. Qadağan olunmuş keçid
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
  cəhddən sonra 15 dəqiqəlik blok, bütün rollar üçün
  məcburi 2FA.
- **CSRF:** dəyişdirici sorğular `X-CSRF-Token` başlığı tələb edir.
- **CSP:** hər səhifəyə ayrıca nonce, kənar skript yoxdur.
- **Audit jurnalı:** vacib əməliyyatlar dəyişdirilə bilməyən jurnala yazılır.
- **Xəta izləmə (Sentry, istəyə bağlı):** cookie, başlıq, sorğu body-si və istifadəçi məlumatı
  göndərilmir.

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
│   │   │   │   ├── pos/           kassa: növbə, piştaxtada satış, çek
│   │   │   │   ├── payments/      provayder interfeysi, callback, reconciliation, geri qaytarma
│   │   │   │   ├── menu/          kateqoriya, məhsul, seçimlər, şəkillər
│   │   │   │   ├── tables/        masalar və QR tokenləri
│   │   │   │   ├── users/         işçilər
│   │   │   │   ├── venues/        məkan ayarları
│   │   │   │   ├── reports/       satış hesabatları, CSV
│   │   │   │   ├── audit/         audit jurnalı
│   │   │   │   └── platform/      super_admin: məkanlar və platforma statistikası
│   │   │   ├── realtime/          Socket.IO server və hadisə şini
│   │   │   ├── openapi/           API sənədi (OpenAPI) və Swagger UI
│   │   │   ├── lib/               şifrələmə, parol, şəkil emalı, satış hesabı, loq, audit, Sentry
│   │   │   ├── seed.ts            demo məkan və istifadəçilər
│   │   │   ├── demo-menu.ts       demo menyu: 5 kateqoriya, 10 alt kateqoriya, 50 məhsul
│   │   │   ├── demo-images.ts     demo şəkillərin linkləri və müəllif məlumatı
│   │   │   ├── qr.ts              masaların QR kodlarını fayla yazır
│   │   │   ├── import-menu.ts     menyunu başqa bazadan idxal edir (pnpm menu:import)
│   │   │   ├── menu-descriptions.ts  demo menyunun təsvirlərini yeniləyir (pnpm menu:descriptions)
│   │   │   ├── migrations.ts      köhnə masalara nömrə və kod verir
│   │   │   └── db-indexes.ts      baza indekslərini yaradır (deploy addımı)
│   │   ├── test/                  inteqrasiya testləri (Vitest + Supertest)
│   │   └── Dockerfile
│   ├── web/                       Next.js tətbiqi
│   │   ├── app/[locale]/
│   │   │   ├── (customer)/        t/[token], menu, cart, orders, orders/[id]
│   │   │   ├── admin/             login, two-factor, forgot/reset-password
│   │   │   │   └── (panel)/       sifarişlər, statistika (reports), menu, tables, staff,
│   │   │   │                      payments, pos, settings, audit, venues, platform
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
├── docs/                          bu sənəd, security.md (OWASP) və README ekran şəkilləri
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
| `pnpm menu:descriptions [--apply]`        | Seed-siz demo menyu təsvirlərini yeniləyir         |
| `docker compose --profile app up --build` | Bütün sistemi konteynerlərdə işə salır             |

**API sənədi:** http://localhost:3000/api/v1/docs (yalnız development), JSON:
`/api/v1/openapi.json`. Yeni marşrut [document.ts](../apps/api/src/openapi/document.ts)-ə də yazılmalıdır,
əks halda test düşür.

## Testlər

- **Unit və inteqrasiya** (`pnpm test`): `qrpay_test` bazası və Redis-in 15 nömrəli bazası. Hissələri
  paralel işlətmək üçün `TEST_MONGODB_URI` (`qrpay_test_1` …) və `TEST_REDIS_URL` (11–13) verib
  `vitest run --shard=1/3` işlədin.
- **E2E** (`pnpm e2e`): production build-i 3100/4100 portlarında, `qrpay_e2e` bazası və Redis-in
  14 nömrəli bazası ilə. Dev serverə, demo məlumata və `.env`-ə toxunmur. Ssenarilər: QR-dan
  sifarişə və ödənişə qədər tam müştəri axını, sifarişin rədd edilməsi, admin 2FA, menyu redaktəsi,
  QR yeniləmə, rol icazələri, 404 və CSP.
- **CI** hər PR-da lint, typecheck, test, build və E2E işlədir, Lighthouse ballarını job xülasəsinə
  yazır.

## Docker ilə öz serverində (hər iki hissə bir serverdə)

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
6. Ehtiyat nüsxə: MongoDB (şəkillər də oradadır, bax [BACKUP.md](BACKUP.md)) və `ENCRYPTION_KEY`.

## Production-dan əvvəl

- **Ayrıca baza.** Sistemə öz bazasını verin (`MONGODB_URI`-dəki baza adı). Başqa tətbiqin bazası
  ilə paylaşmayın: kolleksiya adları (`users`, `orders`, `payments`) üst-üstə düşə bilər.
- **IP və proxy.** Web-in qarşısında `X-Forwarded-For`-u özü yazan edge (Vercel, nginx) olmalı və
  `TRUST_PROXY` ona uyğun qoyulmalıdır (edge → Next.js → API üçün `1`, Vercel → Render üçün `2`). `0` qalsa, bütün
  istifadəçilər bir IP limitini bölüşür. Edge olmadan `1` qoyulsa, limitdən saxta IP ilə yayınmaq olur.
- **API** internetə yalnız web-in müraciəti üçün açıq olmalıdır.
- **MongoDB və Redis** parol və TLS ilə qorunmalıdır. Compose faylı yalnız lokal iş üçündür.
- **`ENCRYPTION_KEY`** itərsə, 2FA və ödəniş açarları bərpa olunmur: ehtiyat nüsxəsini saxlayın.
- **İndekslər** API image-i hər başlanğıcda `dist/db-indexes.js` ilə yaradır. Docker-siz deploy-da `pnpm db:indexes` əl ilə işlədilməlidir.
- **E-poçt** istənilən SMTP ilə işləyir (`SMTP_URL`, `MAIL_FROM`). Render-in pulsuz planı 25, 465 və 587 portlarını bağlayır: orada 2525 portunu dəstəkləyən xidmət (məsələn, Brevo) lazımdır. Boş qalsa, parol bərpası və gündəlik hesabat göndərilmir. İstehsalda şifrələnməyən (STARTTLS-siz) bağlantı rədd edilir.
- **Hüquqi mətnlər** ([apps/web/lib/legal](../apps/web/lib/legal)): hüquqşünas yoxlamalı,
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
