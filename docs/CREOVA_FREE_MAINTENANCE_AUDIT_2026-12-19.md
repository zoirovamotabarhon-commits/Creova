# CREOVA — Bepul texnik maintenance auditi

Sana: 2026-12-19  
Repo: `zoirovamotabarhon-commits/Creova`  
Asosiy branch: `main`  
Supabase loyiha: `krlvzkfevvgorhwaplcb`

## 1. Ish doirasi va xavfsizlik chegaralari

- GitHub `main`, GitHub Actions, Supabase loyiha holati, Edge Functions, migratsiyalar, Security/Performance/Health Advisor, Render xizmatlari va mavjud video test natijalari tekshirildi.
- Chat funksiyasi, Chat jadvallari, Chat RLS, Chat Storage siyosatlari va Chat Edge Functions o'zgartirilmadi.
- Pullik AI inference, Paddle Live to'lovlari yoki pullik hosting ishga tushirilmadi.
- Supabase sxemasiga yangi migratsiya kiritilmadi; real wallet va to'lov yozuvlari o'zgartirilmadi.

## 2. GitHub va CI

Tekshiruv boshlangandagi `main` commit: `305d2846577a1a24c7f8c39487d1a55cf43624cc`.

GitHub Actions run #1037 muvaffaqiyatli yakunlangan:
- Test / Typecheck / Lint — SUCCESS.
- Android Release APK build — SUCCESS.
- Navigation audit va i18n validation — SUCCESS.
- Deno payment/Edge Function type-check — SUCCESS.
- FFmpeg long-form renderer integration — SUCCESS.

Run: https://github.com/zoirovamotabarhon-commits/Creova/actions/runs/50368541382

APK artifact: `creova-release-apk`, 36,606,779 bytes.  
Artifact muddati: 2027-01-01 gacha.

### ESLint tozalash

CI #1037 da 0 ta lint error va 3 ta warning bor edi:
- `workers/video-renderer/test/renderer.integration.mjs`: ishlatilmagan `mkdir` importi — olib tashlandi; ushbu audit commitida `main` ga saqlandi.
- `core/ai/AIClient.ts` va `services/chatFiles.ts`: warninglar Chat/shared qatlamiga tegish ehtimoli sababli ataylab o'zgartirilmadi.

Yangi commitdan keyingi CI qayta tasdig'i ushbu hisobot tayyorlanayotgan vaqtda kutilmoqda.

### NPM audit

2026-12-18 CI hisobotida 23 ta moderate, 0 high, 0 critical zaiflik ko'rsatilgan. `npm audit fix --force` bajarilmadi: u Expo SDK 58 bilan mos kelmaydigan major dependency o'zgarishlarini kiritishi mumkin. Lockfile va Expo mosligini tekshirmasdan paketlarni majburan almashtirish xavfsiz emas.

## 3. Video Studio va Renderer

- Supabase `video-studio-worker` ACTIVE v25; `video-studio-enqueue` ACTIVE v22.
- `creova-video-studio-worker` cron vazifasi har daqiqada ishlashga sozlangan va ACTIVE.
- Cron tarixida 4,495 ta muvaffaqiyatli ishga tushish qayd etilgan.
- Render'dagi to'g'ri renderer xizmati `creova-video-renderer-91ja` `main` branch va ushbu repo bilan bog'langan; so'nggi ko'rilgan deploy LIVE.
- Render xizmati hozir Free rejada. Render logida server port 10000 da ishga tushgani va service live bo'lgani qayd etilgan.
- Renderer FFmpeg orqali kliplarni birlashtirish, ASS subtitrlarni videoga kuydirish, CREOVA watermark qo'shish va MP4 eksport qilishni qo'llaydi.

CI'dagi 14 ta renderer integration/unit testi muvaffaqiyatli:
1. FFmpeg kliplarni birlashtiradi, subtitr va CREOVA watermarkni MP4 ichiga kuydiradi.
2. 15 daqiqalik render uchun 8 soniyali kliplar manifesti qabul qilinadi.
3. 15 daqiqadan uzun so'rov rad etiladi.
4. Yetarli klip davomiyligi bo'lmasa rad etiladi.
5. 16:9, 9:16, 1:1 formatlar tekshiriladi.
6. Noto'g'ri subtitr cue'lari rad etiladi.
7. ASS joylashuvi va vaqt formatlari tekshiriladi.
8. 120 dan ortiq klip rad etiladi.
9. 48 ta subtitr tili tekshiriladi.
10. CREOVA watermark matni va butun video davomida ko'rinishi tekshiriladi.

Bu CI testlari renderer kodini tekshiradi; haqiqiy foydalanuvchi videosini provider'dan olib, telefon orqali to'liq eksport qilish sinovi o'rnini bosmaydi.

### Bepul provider sinovi

Supabase'dagi bitta 60 soniyalik bepul test vazifasida 8 ta klip rejalashtirilgan, lekin Hugging Face Gradio bo'sh error event qaytargan. Natijada 8/8 klip failed, 0 ta klip completed bo'lgan. Test metadata'sida `freeTestMode=true`, `coinCost=0`; ushbu test uchun generation debit mavjud emas. Bu tashqi provider mavjudligi/ishonchliligi bilan bog'liq, FFmpeg render xatosi emas.

Boshqa bitta video generation `queued` holatida va unga 15 coin debit yozilgan. Unga tegilmadi, qayta ishga tushirilmadi va pullik inference boshlanmadi.

Render hisobida yana eski `creova-video-rendere` xizmati ham bor: u eski `creova-app` reposiga ulangan va ko'rilgan deploylari build_failed. U o'chirilmadi, chunki bu destruktiv amal va hozircha uning ishlatilmayotgani to'liq tasdiqlanmagan.

## 4. Supabase holati

- Project status: `ACTIVE_HEALTHY`.
- DB engine: PostgreSQL 17.
- Video worker, enqueue, coin-operation, music-generate, voice-generate, speech-to-text va video-studio-translate Edge Functions ACTIVE.
- Hozirgi versiyalar: worker v25, enqueue v22, coin-operation v15, music-generate v14, voice-generate v15, speech-to-text v11, video-studio-translate v12.
- Video Studio migratsiyalari, shu jumladan clip queue, 15 daqiqalik limit, bepul test limiti va worker polling tuzatishlari live migration ledger'da qayd etilgan.

### Storage

Quyidagi bucketlar private:
- `videos`: har bir obyekt uchun 200 MiB limit.
- `generation-assets`: 50 MiB.
- `chat-files`: 500 MiB.

Foydalanuvchi bo'yicha umumiy video kvotasi 5 GiB bo'lishi alohida DB trigger bilan boshqariladi. 5 GiB kvota bitta faylning 200 MiB limitini bekor qilmaydi.

### Advisor natijalari

- Health Advisor: joriy lint topilmalari yo'q.
- Security: 3 ta ichki jadvalda RLS yoqilgan, lekin policy yo'q; ular client rollariga SELECT bermaydigan server-only jadvallar sifatida saqlanadi.
- Anonymous policy warninglar cron extension, Chat jadvallari va Chat Storage siyosatlarida qolgan. Chat/Storage siyosatlariga tegilmadi.
- Leaked Password Protection o'chirilgan; hozirgi Free konfiguratsiyada bu imkoniyatni yoqish mumkin emas.
- Performance Advisor: 7 ta RLS initplan warning Chat jadvallariga tegishli; 12 ta unused index tavsiyasi mavjud. Trafik va query rejasini ko'rmasdan indekslarni o'chirish xavfli, Chat qatlamiga ham tegilmadi.

## 5. Coin, Music va Voice

- `coin-operation` ACTIVE v15; server-side debit/refund va idempotency mexanizmi mavjud.
- `music-generate` ACTIVE v14; xato holatida generation refund yo'li mavjud.
- `voice-generate` ACTIVE v15; feature gate va refund yo'li mavjud.
- CI payment signature/package testlari va non-Chat Edge Function type-check muvaffaqiyatli.
- Real Paddle Live to'lovlari yoqilmadi. Real provider generation testlari pullik xarajat keltirishi mumkinligi sababli boshlanmadi.

## 6. Subtitrlar

- 48 ta noyob til kodi CI testidan o'tgan.
- SRT parser va ASS renderer uchun unit/integration testlar mavjud.
- MP4 eksportida subtitrlar burn-in qilinishi testdan o'tgan.
- Avtomatik speech-to-text va tarjima provider'lari feature flag va API credential talab qiladi; pullik/provider ruxsatisiz faollashtirilmadi.

## 7. Hali tashqi tasdiq yoki qurilma talab qiladigan ishlar

- Android APK'ni haqiqiy telefonga o'rnatib login, kamera, galereya, audio, subtitr va tarmoq uzilishi sinovlarini o'tkazish.
- Hugging Face bepul Space barqarorligini kuzatish; bo'sh error event kod bilan bartaraf etilmaydi.
- Renderer readiness endpoint'ini worker bilan real HTTP end-to-end sinash; Render deploy LIVE, lekin bu tekshiruvda tashqi HTTP endpoint'ga to'g'ridan-to'g'ri ulanish tasdiqlanmadi.
- Leaked Password Protection — tarif cheklovi.
- NPM moderate zaifliklarini Expo SDK 58 bilan mos, xavfsiz dependency yangilash orqali kamaytirish.
- Paddle Live va pullik AI inference — faqat alohida tasdiqdan keyin.

## 8. Yakuniy xulosa

Kod/CI qatlamida TypeScript, lint, unit testlar, Deno type-check, navigation, i18n, Android APK va FFmpeg renderer testlari muvaffaqiyatli. Bitta xavfsiz renderer lint warningi tuzatilib `main` ga saqlandi. Chat va moliyaviy/live xizmatlarga tegilmadi.

CREOVA hali production-ready deb e'lon qilinmaydi: haqiqiy Android telefon testi, provider'dan klip olishning barqarorligi va renderer readiness/MP4 end-to-end sinovi yakunlanishi kerak.

## 9. 2026-12-19 yakuniy CI qayta tekshiruvi

Audit hisobotidan keyin `main` dagi commit `ee08ee67ed3170f4314c58374ca08055a352ba1d` uchun GitHub Actions run #1039 ham to'liq muvaffaqiyatli yakunlandi:
- Test / Typecheck / Lint — SUCCESS.
- Android Release APK — SUCCESS; APK artifact upload qilindi.
- Artifact: `creova-release-apk`, 36,606,802 bytes; SHA-256 `bffc618dfd6bbec67c489f4432f3e4fb644072b31775088c6819c81656399883`.
- Artifact muddati: 2027-01-02 11:31 UTC.
- Run: https://github.com/zoirovamotabarhon-commits/Creova/actions/runs/50480075122

Bu natija APK build va CI holatini tasdiqlaydi; haqiqiy Android qurilma testi o'rnini bosmaydi. Renderer /health manzilini web tekshiruv vositasi orqali ochish imkoni bo'lmadi, shuning uchun HTTP health-check natijasi tasdiqlangan deb ko'rsatilmaydi.

### Provider API tekshiruvi

2026-12-19 da Hugging Face Space `KingNish/wan2-2-fast` ning joriy `app.py` fayli tekshirildi. Undagi `generate_video` UI input tartibi worker yuborayotgan 10 ta qiymat bilan mos: image, prompt, height, width, negative prompt, duration, guidance scale, steps, seed, randomize seed. Shuning uchun oldingi bo'sh error event'ni aniq input-argument tartibi xatosi deb tasdiqlash uchun dalil yo'q. Space public ZeroGPU resursidan foydalanadi; bepul inference barqarorligi tashqi navbat/quota'ga bog'liq. Pullik nusxa yoki boshqa billing talab qiladigan provider yoqilmadi.
