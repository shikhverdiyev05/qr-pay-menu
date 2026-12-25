# Bazanın ehtiyat nüsxəsi

MongoDB Atlas-ın pulsuz klasterində ehtiyat nüsxə yoxdur. Ona görə nüsxəni hər gecə saat 04:23-də
(Bakı) ayrıca **özəl** GitHub repo-su çıxarır:

1. baza tam oxunur (`mongodump`, şəkillər də daxil olmaqla);
2. nüsxə boş bazaya bərpa edilir və əsas kolleksiyaların dolu olduğu yoxlanılır;
3. nüsxə sertifikatla şifrələnir və repo-da artifact kimi saxlanılır: hər gün 30 gün, bazar günləri 90 gün.

Nüsxəni yalnız `private-key.pem` açır. GitHub-da bu açar yoxdur. Xəta olsa, GitHub iş axınını quran
şəxsə məktub göndərir (GitHub → Settings → Notifications → Actions).

> Bu repo ictimaidir: nüsxələri, açarı və bazanın ünvanını **heç vaxt** bura yükləməyin.

## Qurmaq (bir dəfə)

Docker və OpenSSL 3 lazımdır (Windows-da Git Bash ilə gəlir).

1. Açarları repo-dan kənar qovluqda yaradın:

   ```bash
   bash ops/backup/new-key.sh ~/qrpay-backup-key
   ```

   `private-key.pem`-i iki etibarlı yerdə saxlayın (parol meneceri, fləş kart). **İtsə, heç bir nüsxə
   açılmır.** Başqasının əlinə düşsə, nüsxəni əldə edən onu oxuya bilər.

2. Atlas → **Database Access** → yeni istifadəçi. Ona yalnız oxumaq icazəsi verin.
3. Özəl repo yaradın və iki fayl qoyun:
   - `certificate.pem` (gizli deyil);
   - `.github/workflows/backup.yml`: [ops/backup/workflow.yml](../ops/backup/workflow.yml) faylının surəti.
4. Özəl repo → **Settings → Secrets and variables → Actions** → `MONGODB_URI`: 2-ci addımdakı
   istifadəçi ilə tam ünvan, bazanın adı ilə birlikdə.
5. **Actions → Backup → Run workflow** ilə birinci nüsxəni əl ilə çıxarın.

## Bərpa etmək

1. Özəl repo → **Actions** → lazım olan günün işi → artifact-ı yükləyib açın: içində `backup.cms` var.
2. **Yeni** baza adına bərpa edin. Skript dolu bazaya yazmır, köhnə məlumata toxunmur:

   ```bash
   read -rs MONGODB_URI && export MONGODB_URI   # yazmaq icazəsi olan ünvan, ekranda görünmür
   bash ops/backup/restore.sh backup.cms ~/qrpay-backup-key/private-key.pem qrpaymenu_restored
   ```

3. Render → `qrpay-api` → `MONGODB_URI`-də bazanın adını yenisi ilə əvəz edin.

`ENCRYPTION_KEY` nüsxəyə düşmür. Onu ayrıca saxlayın: onsuz 2FA açarları oxunmur.

## Bilmək lazımdır

- Nüsxə gündə birdir: ən pis halda son bir günün məlumatı itir.
- Pulsuz klaster `--oplog` dəstəkləmir, yəni nüsxə bir neçə saniyə ərzində oxunur. Gecə çıxarılması
  bu vaxt sifariş gəlməsinin qarşısını almaq üçündür.
- Skriptlər CI-də hər dəfə yoxlanılır ([drill.sh](../ops/backup/drill.sh)): nüsxə, bərpa, eynilik,
  səhv açar, zədələnmiş fayl və dolu baza.
