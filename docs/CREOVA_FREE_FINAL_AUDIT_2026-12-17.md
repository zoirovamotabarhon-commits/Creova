# CREOVA — bepul xavfsizlik va interfeys yakuniy auditi

Sana: 2026-12-17  
Branch: `main`  
Repo: `zoirovamotabarhon-commits/Creova`

## 1. Coin xavfsizligi

- `coin-operation` Edge Function v9 deployed; JWT tekshiruvi yoqilgan.
- Faqat qat'iy JSON number, musbat safe integer coin miqdori qabul qilinadi; `"100"` kabi string rad etiladi.
- Reference ID bo'sh bo'lmasligi shart.
- Refund faqat asl generation debit bilan bir xil foydalanuvchi, reference va summa uchun ishlaydi.
- Takroriy debit/refund balansni ikkinchi marta o'zgartirmaydi.
- DB RPC SECURITY DEFINER, bo'sh search_path va service_role-only EXECUTE bilan cheklangan.
- 9 ta rollback-only sinov muvaffaqiyatli: duplicate debit, mismatched retry, zero amount, invalid type/reason, insufficient balance, refund without debit, mismatched refund, duplicate refund.
- Sinovlar yakunida barcha yozuvlar rollback qilindi; real wallet balansi va Paddle to'lovi o'zgartirilmadi.

## 2. Supabase migratsiya va RLS auditi

- Avvalgi 24 ta mos kelmagan SQL fayl bittalab tekshirildi; tafsilotlar: [supabase-migration-review-2026-12-17.md](supabase-migration-review-2026-12-17.md).
- Hech bir eski migratsiya ommaviy qayta ishga tushirilmadi.
- Chat’ga tegishli 7 ta migratsiya, Chat jadvallari, Chat RLS va Chat Storage siyosatlari o'zgartirilmadi.
- Non-Chat egaga tegishli 10 jadvaldagi RLS owner policy anonim JWT'ni rad etadigan shart bilan yangilandi.
- Anonim-auth JWT simulyatsiyasida wallet ko'rinadigan qatorlar: 0.
- Oddiy authenticated JWT simulyatsiyasida o'z wallet qatori: 1.
- Yangi migratsiya: `20261217004658_restrict_anonymous_auth_non_chat_owner_policies`; Supabase ledgerda qayd etilgan va SQL manbasi `main` ga qo'shilgan.

### Security Advisor — yangilangan holat

- Anonymous Access: 5 ogohlantirish qoldi — cron extension jadvallari (2), Chat jadvallari (2), `storage.objects` (1). Chat/Storage siyosatlari va extension cron siyosatlari bu ish doirasida o'zgartirilmadi.
- Leaked Password Protection: 1 ogohlantirish. Hozirgi Free sozlamada bu Auth funksiyasini yoqib bo'lmaydi.
- RLS enabled, no policy: 3 ta informational holat — `paddle_payment_events`, `rate_limit_counters`, `vision_analysis_usage`. Live grant tekshiruvida anon va authenticated uchun SELECT ruxsati yo'q; service_role uchun bor. Bu ichki jadvallarga faqat Advisor'ni yashirish uchun public policy qo'shilmadi.

## 3. Interfeys va navigatsiya

Avtomatik tekshiruv quyidagilarni qamrab oladi:
- Expo Router fayllari va Stack deklaratsiyalari;
- literal `router.push`, `router.replace`, `router.navigate`, `href` manzillari;
- navigatsiya audit skripti CI'ga ulangan.

`components/BottomNavigation.tsx` ichidagi Home, AI, Profile va Settings tugmalarining yo'q `onPress` handlerlari tuzatildi; route, accessibility label va kamida 44 px hit area qo'shildi.

Chat kodi o'zgartirilmadi.

## 4. CI va Android APK

GitHub Actions run: [#49941702126](https://github.com/zoirovamotabarhon-commits/Creova/actions/runs/49941702126)

- Test / Typecheck / Lint: SUCCESS.
- Build Android Release APK: SUCCESS.
- Android release APK artifact: `creova-release-apk` (36,604,863 bytes; 2026-12-31 gacha saqlanadi).
- CI'da i18n, navigation audit, TypeScript, ESLint, unit tests, Deno tests, payment Edge Function type-check va FFmpeg long-form renderer integration test muvaffaqiyatli.
- APK artifactni yuqoridagi Actions run sahifasidan olish mumkin.

APK build muvaffaqiyati fizik telefonda o'rnatish va barcha ruxsatlarni sinash o'tdi degani emas.

## 5. NPM security audit

CI tomonidan 2026-12-17 kuni olingan `npm audit` hisoboti:
- 23 ta moderate finding.
- 0 high, 0 critical.
- 0 low.
- 1,488 dependency node hisoblangan.

Avtomatik tavsiya Expo 52 / jest-expo 56 kabi SDK 58 bilan mos kelmaydigan major downgrade'larni ham taklif qilmoqda. Shu sabab `npm audit fix --force` bajarilmadi. Expo SDK 58, React Native va Jest Expo mosligini buzmasdan xavfsiz yangilash alohida dependency matrix va test talab qiladi. Hisobot artifact: Actions run ichidagi `npm-security-audit`.

## 6. Hali fizik qurilmada bajarilishi kerak

Quyidagilarni haqiqiy Android qurilmada sinash kerak:
- Kamera: ruxsat berish/rad etish, suratga olish, bekor qilish.
- Galereya: rasm tanlash, bekor qilish, ruxsat holatlari.
- Musiqa: playback, pause/resume/stop, background va tarmoq uzilishi.
- Ovoz: yozish, bekor qilish, qayta eshitish, mikrofon ruxsati.
- Subtitr: SRT yuklash, noto'g'ri SRT xabari, til/uslub/joylashuv, yoqish-o'chirish.
- Tarmoq uzilishi: qayta urinish, takroriy coin yechilmasligi va refund.

Bu testlar bajarilmaguncha statusi PENDING bo'lib qoladi. Statik audit yoki CI build ularning o'rnini bosmaydi.

## 7. Bepul rejimdagi aniq cheklovlar

- Paddle Sandbox; real to'lovlar yoqilmagan.
- `VIDEO_STUDIO_ENABLED=false` va `VOICE_GENERATION_ENABLED=false` saqlanadi.
- 15 daqiqagacha video rejalash 60 tagacha 15 soniyalik klipga mo'ljallangan.
- Foydalanuvchi uchun yig'ma video storage kvotasi 5 GiB trigger bilan tekshiriladi.
- Hozirgi `videos` bucket bitta obyekt limit: 200 MiB. Project-level upload cap alohida va pastroq bo'lishi mumkin.
- Manual SRT va avtomatik STT/48 tilga tarjima bir xil imkoniyat emas; avtomatik provider yoqilmagan.
- Doimiy renderer hostingi va real MP4 end-to-end deploy qilinmagan.
- Leaked Password Protection hozirgi Free sozlamada yoqilmaydi.

## 8. Yakun

Bepul kod darajasida coin validatsiyasi, rollback sinovlari, navigatsiya audit CI, BottomNavigation tuzatishi, non-Chat RLS tuzatishi, 24 SQL faylning file-by-file ko'rigi va texnik qo'llanmalar yangilandi. Android APK CI'da muvaffaqiyatli build qilindi.

Ishga tushirishdan oldin qolgan majburiy amallar: fizik Android qurilma testlari, Expo SDK 58 bilan mos dependency security yangilash, provider/renderer hosting qarorlari va real to'lovlar uchun alohida tasdiq.
