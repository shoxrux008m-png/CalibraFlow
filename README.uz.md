# CalibraFlow

Kalibrlash laboratoriyasi uchun React, TypeScript, Vite va Supabase asosidagi ish joyi. Interfeys ingliz tilida. Kalibrlash yozuvlari, mijozlar, uskunalar, PDF sertifikatlar, QR kodlar va muddatlar qo‘llab-quvvatlanadi.

## Tez boshlash

Node.js 22.12 yoki yangiroq versiya kerak.

```sh
npm install
npm run dev
```

Brauzerda terminal ko‘rsatgan manzilni oching. Supabase sozlanmasa, ilova sun’iy ma’lumotlar bilan demo rejimida ishlaydi. Demo o‘zgarishlari brauzerda saqlanadi. Demo rejimida PDF yuklash va haqiqiy autentifikatsiya ishlamaydi. Yon paneldan mijoz ko‘rinishini sinash mumkin.

```sh
npm test
npm run build
npm run preview
```

Testlar mahalliy PostgreSQL (PGlite) nusxasida migratsiya, RLS, audit, yozuvlarni bekor qilish va ma’lumotlar izolyatsiyasini tekshiradi. PDF tekshiruvi va sana chegaralari ham sinovdan o‘tadi. PGlite Supabase Auth yoki Storage xizmatining o‘zini ishga tushirmaydi.

## Supabase ulash

1. Supabase Free loyihasini yarating. Pullik imkoniyatlarni yoqmang.
2. Authentication sozlamalarida ochiq ro‘yxatdan o‘tishni o‘chiring. Founder panel orqali foydalanuvchilarni yaratsin.
3. Supabase CLI bilan yangi test loyihasiga ulaning va migratsiyani qo‘llang. Mavjud jonli bazaga qo‘llashdan oldin migratsiyani alohida tekshiring.

```sh
supabase login
supabase link --project-ref YOUR_TEST_PROJECT_REF
supabase db push
supabase functions deploy certificates
```

4. Supabase SQL Editor orqali laboratoriya, mijoz va membership yozuvlarini yarating. Auth foydalanuvchi UUID sini membership.user_id ga yozing. Client uchun shu laboratoriyaga tegishli client_id majburiy. Har foydalanuvchi bitta laboratoriyaga bog‘lanadi. Owner va staff huquqlari bir xil. Ochiq ro‘yxatdan o‘tish va ilovadan rol o‘zgartirish mavjud emas.
5. Faqat sintetik sinov loyihasida ixtiyoriy seed ishlatish mumkin. Avval Auth panelda test owner yarating. PostgreSQL klienti orqali quyidagi faylni owner UUID bilan ishga tushiring.

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v owner_id=YOUR_AUTH_USER_UUID -f scripts/seed-demo.sql
```

6. .env.example nusxasini .env.local nomi bilan saqlang. VITE_SUPABASE_URL va VITE_SUPABASE_PUBLISHABLE_KEY qiymatlarini Supabase panelidan oling. Secret yoki service-role kalitini VITE o‘zgaruvchisiga yozmang. Vite’ni qayta ishga tushiring.
7. Auth Site URL ni joylashtirilgan sayt manziliga sozlang. QR havolasi uskunaning ichki sahifasiga olib boradi. Kirishdan so‘ng shu sahifa ochiq qoladi.

## Xavfsizlik

Barcha ilova jadvallarida RLS va aniq ruxsatlar bor. Kompozit tashqi kalitlar laboratoriyalar orasidagi bog‘lanishni cheklaydi. Kalibrlash paytida mijoz uskunadan olinadi va keyinchalik o‘zgarmaydi. Uskuna boshqa mijozga o‘tsa, avvalgi PDF yangi mijozga berilmaydi.

PDF fayllari private certificates bucket’da saqlanadi. Foydalanuvchilarga Storage obyektlariga bevosita kirish berilmaydi. certificates Edge Function foydalanuvchini tekshiradi, PDF hajmi va sarlavhasini tasdiqlaydi, keyin yozuvni saqlaydi. Saqlash rad etilsa, bog‘lanmagan faylni tozalashga urinadi. PDF ochish uchun 60 soniyalik havola faqat o‘qishga ruxsat berilgan yozuvga yaratiladi. Bog‘langan faylni o‘chirish amali foydalanuvchiga berilmaydi. Edge Function server kalitlarini muhitdan oladi.

PDF sarlavhasini tekshirish zararli faylni aniqlash kafolatini bermaydi. Haqiqiy hujjatlardan oldin founder mijoz roziligi, saqlash hududi, o‘chirish tartibi va zararli fayl tekshiruvini hal qilishi kerak. Vaqtinchalik signed URL olgan shaxs havola muddati tugaguncha undan foydalanishi mumkin.

## Jonli ruxsat sinovlari

Faqat alohida sintetik Supabase loyihasida ikki laboratoriya, ikki owner, bir laboratoriyaga tegishli ikki client va client A ga tegishli faol uskuna yarating. scripts/test-live.mjs uchun SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, CALIBRA_TEST_EQUIPMENT_A, TEST_OWNER_A_EMAIL, TEST_OWNER_A_PASSWORD va qolgan OWNER_B, CLIENT_A, CLIENT_B uchun mos EMAIL hamda PASSWORD muhit qiymatlarini xavfsiz kiriting. CALIBRA_LIVE_TEST qiymatini YES qilib ishga tushiring.

```sh
node scripts/test-live.mjs
```

Bu sinov sintetik kalibrlash va audit yozuvlarini yaratadi, uskunani vaqtincha boshqa mijozga o‘tkazadi va yozuvni sabab bilan bekor qiladi. Yozuvlar o‘chirilmaydi. To‘xtab qolsa, test uskunasining mijozini va test yozuvini panelda tekshiring. Kalit va parollarni Git’ga kiritmang.

## Cloudflare Pages

GitHub’da private repository yarating va kodni unga joylang. Cloudflare Pages’da shu repository’ni ulang. Build command npm run build, output directory dist, Node versiyasi 22 yoki yangiroq bo‘lsin. VITE_SUPABASE_URL va VITE_SUPABASE_PUBLISHABLE_KEY ni loyiha environment variables bo‘limida kiriting. public/_redirects ichki sahifalarni bevosita ochishga imkon beradi. Deploy tugagach, Auth Site URL ni aniq HTTPS manziliga yangilang.

Oldingi frontend deployment’ga qaytish uchun Pages loyihasining Deployments bo‘limida oldingi muvaffaqiyatli production deployment’ni tanlang va rollback amalini bajaring. Baza migratsiyalari alohida boshqariladi. Oldingi frontend bilan sxema mosligini tekshiring. Jonli bazani reset qilmang.

## Zaxira

Supabase Free avtomatik zaxirasiga tayanmang. CLI, Docker va Node.js kerak. Backup uchun alohida, shifrlangan va kirishi cheklangan katalog tanlang. Windows’da katalog ACL huquqlarini ham sozlang. Skript Git ish joyidan tashqaridagi katalogni talab qiladi.

Quyidagi qiymatlarni xavfsiz muhit orqali bering

- CALIBRA_BACKUP_DIR — zaxira katalogining to‘liq manzili
- SUPABASE_DB_URL — bazaning direct yoki session pooler ulanish manzili
- SUPABASE_URL — Supabase loyiha manzili
- SUPABASE_SERVICE_ROLE_KEY — faqat serverda ishlatiladigan kalit
- SUPABASE_CLI — ixtiyoriy CLI bajariluvchi fayli manzili

```sh
node scripts/backup.mjs
node scripts/verify-backup.mjs PATH_TO_BACKUP
```

Skript roles, schema va data SQL fayllarini CLI orqali oladi, certificates bucket fayllarini yuklab oladi va SHA-256 tekshiruvlarini yozadi. CLI ulanish manzilini jarayon argumentida qabul qiladi, shu sababli zaxirani ishonchli kompyuterda bajaring. Nusxalarda maxfiy ma’lumotlar bo‘lishi mumkin. Git’ga qo‘shmang.

### Alohida loyihada tiklash sinovi

1. Yangi, bo‘sh sintetik Supabase test loyihasini yarating. Manba va nishon loyiha manzillarini tekshiring.
2. verify-backup.mjs bilan fayl nazorat summalarini tekshiring.
3. Supabase’ning Backup and Restore yo‘riqnomasiga muvofiq roles.sql, schema.sql va data.sql ni yangi loyiha bazasiga tiklang. RLS va grantlarni qayta tekshiring. Managed auth/storage sxemalarini ko‘chirish tafsilotlari uchun rasmiy yo‘riqnomani ko‘ring.
4. Nishon loyihaning SUPABASE_URL va server kalitini xavfsiz muhitga kiriting. RESTORE_TO_ISOLATED_PROJECT qiymatini YES qilib, node scripts/restore-storage.mjs PATH_TO_BACKUP buyrug‘ini bajaring. Skript manba hostiga tiklashni va mavjud faylni ustidan yozishni rad etadi.
5. Auth, yozuvlar soni, PDF nazorat summalari va jonli ruxsat testlarini tekshiring. Natijani qayd eting. Tasdiqlanmaguncha tiklash sinovi yakunlangan hisoblanmaydi.

Rasmiy yo‘riqnoma https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
