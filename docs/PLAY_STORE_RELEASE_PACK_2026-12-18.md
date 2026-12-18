# CREOVA AI — Google Play reliz hujjatlari va holat hisoboti

Sana: 2026-12-18  
Repo: `zoirovamotabarhon-commits/Creova`  
Branch: `main`  
Supabase loyiha: `krlvzkfevvgorhwaplcb`

## 1. Play Store listing — tayyor matn loyihasi

**Ilova nomi:** CREOVA AI

**Qisqa tavsif (80 belgidan kam):**  
AI yordamida rasm, musiqa, ovoz va video yaratish uchun ijodiy platforma.

**To‘liq tavsif:**

CREOVA AI — g‘oyalaringizni raqamli ijodga aylantirishga yordam beradigan AI platformasi.

CREOVA’da mavjud va bosqichma-bosqich yoqiladigan imkoniyatlar:
- AI bilan suhbat va g‘oyalar ustida ishlash;
- matn asosida rasm yaratish va rasmlarni tahlil qilish;
- musiqa va ovoz bilan ishlash;
- video loyihalarini tayyorlash, subtitr qo‘shish va eksport qilish;
- foydalanuvchi hisobini va coin sarfini boshqarish.

Ayrim AI funksiyalari, tillar, video eksport va generatsiya imkoniyatlari xizmat provayderlari, hisob limiti va hududiy mavjudlikka bog‘liq bo‘lishi mumkin. Ilovada ko‘rsatilmagan pullik imkoniyatlar avtomatik ravishda mavjud deb hisoblanmasin.

CREOVA AI’dan foydalanishda yuborilgan matn, media fayllar va hisob ma’lumotlari xizmatni taqdim etish, xavfsizlik va tranzaksiyalarni yuritish uchun qayta ishlanishi mumkin. Batafsil ma’lumot Maxfiylik siyosatida beriladi.

## 2. Data Safety — Play Console uchun ishchi deklaratsiya

Quyidagi jadval yakuniy Google Play javobi emas. Play Console’da har bir savolni real production build, yoqilgan funksiyalar, provayder shartlari va haqiqiy ma’lumot oqimi bilan solishtirib tasdiqlash shart.

| Ma’lumot turi | Hozirgi tekshiruvga ko‘ra | Maqsad / ehtiyot chorasi |
|---|---|---|
| Email / account identifier | Auth orqali ishlatiladi | Hisob, login, qo‘llab-quvvatlash |
| User content (prompts, images, audio, video) | AI va media funksiyalarida ishlatiladi | Foydalanuvchi so‘rovini bajarish; tegishli provayderga yuborilishi mumkin |
| App activity / generation records | Generatsiya tarixi va holati saqlanadi | Funksiyani bajarish, limit va xatolarni kuzatish |
| Financial info / purchase history | Coin ledger va Paddle event metadata mavjud | Xarid va coin hisobini yuritish; karta ma’lumotlari bo‘yicha provayder oqimini alohida tekshirish |
| Diagnostics | Backend va hosting loglari mavjud | Xatolar, xavfsizlik va barqarorlik |

**Minimal yosh bo‘yicha operator qarori:** CREOVA AI uchun minimal foydalanish yoshi 18+ etib tasdiqlandi. Play Console’dagi target audience va content rating sozlamalari shu qarorga moslashtirilsin.

### Koddan tekshirilgan SDK va provayder inventari (2026-12-18)

- Mobil `package.json` tarkibida Supabase JS, Expo audio, image-picker, document-picker, video va localization modullari bor. Tekshirilgan dependency ro‘yxatida reklama yoki analytics SDK aniqlanmadi; bu boshqa build konfiguratsiyasi yoki server loglarida analytics yo‘qligini mutlaq isbotlamaydi.
- `app.json` mikrofon (ovozli xabar), kamera va galereya ruxsatlari uchun izohlarni belgilaydi. Foydalanuvchi yuborgan media fayllari kontent ma’lumotlari sifatida baholanishi kerak.
- Backend kodida Supabase Auth/Database/Storage, Google Gemini API (rasm, musiqa, video, ovoz va speech-to-text yo‘llari), Google Cloud Translation API (video subtitr tarjimasi), Paddle checkout/webhook (hozir sandbox rejimi) va Render video-renderer integratsiyasi ko‘rinadi.
- Koddagi provayder endpointi mavjudligi uning production’da yoqilganini yoki har bir build’da ishlatilganini anglatmaydi. Feature flaglar, production secrets mavjudligi, so‘rov loglari va foydalanuvchi oqimi bilan har birini tekshirish kerak. API kalitlari yoki secret qiymatlari ushbu hujjatga kiritilmaydi.
- Hozircha Play Data Safety uchun ehtiyotkor ishchi tasnif: account identifiers; user content (prompts, photos, audio, video); app activity/generation records; purchase history/financial transaction metadata; diagnostics/log data. Qaysi band “collected”, “shared”, “ephemeral processing” yoki “optional” deb belgilanadi — real release trafik va provayder shartlari bilan tasdiqlanmaguncha yakuniy deb belgilanmaydi.

**Tasdiqlanmagan Data Safety bandlari (Play Console’da javob berishdan oldin aniqlansin):**
- ma’lumotlar “collected” va/yoki “shared” toifasiga qaysi holatda kirishi;
- barcha AI provayderlari va ularning hududlari;
- ma’lumotlarni shifrlash holati va SDK/traffic tekshiruvi;
- foydalanuvchiga o‘chirish so‘rovi yuborish usuli va zaxira nusxalarida saqlanish muddati;
- Play Console target audience va content rating sozlamalari 18+ qaroriga mosligi;
- aniq retention muddatlari.

**Muhim:** Data Safety formasini taxmin bilan to‘ldirmang. Har bir javob production ilovadagi real data flow bilan tasdiqlanishi kerak.

## 3. Maxfiylik siyosati

Loyiha nusxasi: [../PRIVACY_POLICY.html](../PRIVACY_POLICY.html)

**Operator ma’lumotlari:** jismoniy shaxs — Zoirov Olim Xolimjonovich; maxfiylik aloqasi — zoirovamotabarhon@gmail.com. Foydalanuvchi tasdiqlagan telefon va yashash manzili maxfiy hisoblanadi va ushbu ombor hujjatlariga kiritilmagan.

Play Console’ga topshirishdan oldin:
- [x] Operator turi va ismi kiritildi: jismoniy shaxs — Zoirov Olim Xolimjonovich.
- [x] Maxfiylik/qo‘llab-quvvatlash emaili kiritildi: zoirovamotabarhon@gmail.com.
- [ ] Telefon va yuridik manzil Google Play Console / Payments profilida alohida, xavfsiz maydonlarda tasdiqlansin; ularni ommaviy GitHub fayllariga joylamang.
- [x] Minimal yosh operator tomonidan 18+ etib tasdiqlandi; Play Console target audience/content rating bilan moslashtirilsin.
- [ ] AI va to‘lov provayderlari ro‘yxatini production konfiguratsiyaga moslang.
- [ ] Hisobni o‘chirish va ma’lumotni saqlash muddatini real oqim bilan tekshiring.
- [ ] HTML sahifani ommaviy HTTPS manzilda joylashtiring (GitHub Pages yoki boshqa sayt); repository ichidagi faylning o‘zi hali Play Console’da public policy URL borligini anglatmaydi.

## 4. Coin xavfsizligi — 2026-12-18 tekshiruvi

- Supabase `coin-operation` ACTIVE, version 11, JWT talab qiladi.
- Amount faqat musbat safe integer JSON number; string ko‘rinishidagi miqdor qabul qilinmaydi.
- Refund foydalanuvchining o‘ziga tegishli failed/cancelled generation bilan bog‘lanadi.
- Refund RPC asl generation debit, aniq summa va idempotency tekshiruvini bajaradi.
- `generation-update` stale queued/processing non-Chat generatsiyalarni failed holatiga o‘tkazib, mavjud debitni qaytarishga urinadi.
- Live DB agregat tekshiruvida failed non-Chat generatsiyalar: image 4/4 refund, music 1/1 refund; failed va debit bor, ammo refund yo‘q yozuv topilmadi.
- Queued code 7 ta va queued video 1 ta debitga ega; ular hali muvaffaqiyatsiz deb belgilanmagan, shuning uchun refund talab qiluvchi failed yozuv sifatida hisoblanmadi.
- Bu tekshiruv tarixiy ma’lumotlar va kod yo‘lini tasdiqlaydi; mobil telefonda internet uzilishi E2E testi hali bajarilmagan.
- Chat generation ma’lumotlari va Chat kodiga tegilmadi.

## 5. Subtitrlar — kod/test auditi

- Ilova subtitle katalogida 48 ta noyob til mavjud, jumladan Uzbek (`uz`), English (`en`) va Russian (`ru`).
- SRT parser raqamlangan cue’lar, multiline matn, vergul yoki nuqtali millisekund formatini qabul qiladi; noto‘g‘ri, ustma-ust va video davomiyligidan tashqaridagi cue’larni rad etadi.
- ASS subtitle renderer bottom/top/center/custom joylashuv, shrift, rang, fon shaffofligi, outline va shadow sozlamalarini qo‘llaydi.
- Video renderer subtitrlarni MP4’ga burn-in qiladi.
- CI’da subtitle helper testlari, Deno style testlari va FFmpeg renderer integration testlari mavjud.
- 48 til kodi mavjudligi avtomatik transkripsiya va tarjima provayderi ishga tushganini anglatmaydi. STT va tarjima feature flaglari hamda billing/provider ruxsati alohida tasdiqlanishi kerak.

## 6. Android Release build

Oxirgi tasdiqlangan CI run:
- Workflow: [CI / Android Release #969](https://github.com/zoirovamotabarhon-commits/Creova/actions/runs/50062043901)
- Commit: `454a44903ce461790f277fe5271bbd9723dbcea6`
- Test / Typecheck / Lint: SUCCESS
- Android Release APK: SUCCESS
- APK artifact: `creova-release-apk`, 36,604,889 bytes
- Artifact 2026-12-31 gacha saqlanadi.

APK olish: Actions run sahifasini oching → Artifacts → `creova-release-apk`.

Bu CI build muvaffaqiyati; fizik Android qurilmada o‘rnatish, login, kamera/galereya, musiqa, mikrofon, subtitr va tarmoq uzilishi sinovlari hali alohida bajarilishi kerak. Hozirgi build 2026-12-17 dagi commitdan; ushbu hujjat o‘zgarishlaridan keyingi CI build qayta ishga tushishi lozim.

## 7. Yakuniy holat

| Yo‘nalish | Holat |
|---|---|
| 48 til va SRT/ASS subtitr kodlari | Kod va CI testlari mavjud |
| Coin refund/idempotency | Kod va DB agregat tekshiruvi yaxshi; fizik E2E pending |
| Android Release APK | Oxirgi CI’da muvaffaqiyatli; yangi commit CI qayta tasdiqlashi kerak |
| Play listing matni | Loyiha tayyor |
| Privacy policy | Minimal yosh 18+ tasdiqlandi; HTML yangilandi; public hosting va production data flow tekshiruvi kerak |
| Data Safety | Ishchi jadval yangilandi; barcha SDK/provayder va production data flow bilan yakuniy tasdiq pending |
| Fizik telefon testi | Pending |
| Live Paddle / pullik AI | O‘chirilgan; ruxsatsiz yoqilmaydi |
| Chat | O‘zgartirilmagan |

## 8. Release bloklovchilari

1. Privacy policy’ni ommaviy HTTPS URL’da joylashtirish va production data flow bilan yakuniy solishtirish.
2. Google Play Data Safety javoblarini production data flow bo‘yicha tasdiqlash.
3. Android APK’ni haqiqiy telefonda o‘rnatib, qabul sinovlarini bajarish.
4. Play Console’dagi developer account turiga tegishli test va review talablarini tekshirish.
5. AI provider, video worker va real to‘lovlarni faqat alohida xarajat/ruxsat tasdig‘idan keyin yoqish.

Pullik API, Paddle Live yoki pullik hosting yoqilmadi. Chat funksiyasi, Chat jadvallari va Chat Edge Functions o‘zgartirilmadi.
