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

## 2. Data Safety — kod va live Supabase auditi

To‘liq deklaratsiya va har bir Google Play data type bo‘yicha tayyor javoblar:
[docs/GOOGLE_PLAY_DATA_SAFETY_2026-12-18.md](./GOOGLE_PLAY_DATA_SAFETY_2026-12-18.md)

Kod, live DB, Storage bucket’lar va oxirgi 24 soatlik Edge loglar bo‘yicha tasdiqlangan ma’lumotlar:
- Email, user ID, optional name; messages/prompts; photos/videos; audio; files/docs; app interactions/generation history; purchase history; diagnostics; IP loglaridan taxminiy location.
- Supabase Storage bucket’lari: `generation-assets`, `videos`, `chat-files`; barchasi private.
- Edge loglarda IP, user-agent, taxminiy shahar/hudud/mamlakat va request timestamp bor; aniq GPS oqimi topilmadi.
- Tekshirilgan mobil dependency ro‘yxatida reklama/analytics SDK topilmadi.
- Gemini, Google Cloud Translation, Paddle va Render integratsiyalari kodda mavjud; har birining haqiqiy production holati va shartlari alohida tekshiriladi.

**Data Safety bo‘yicha yakuniy bloklovchi:** Gemini API key qaysi Google Cloud project’ga tegishli va unda faol Cloud Billing bor-yo‘qligi Supabase MCP orqali ko‘rinmaydi. Unpaid/free-tier bo‘lsa, Google prompt/fayl/javoblardan mahsulotni yaxshilashda foydalanishi va inson ko‘rigi mumkin — tegishli kontent uchun Shared = Yes. Paid Services bo‘lsa, faqat service-provider sharti bajarilganda Shared = No bo‘lishi mumkin. Google shartlari EEA/CH/UK foydalanuvchilariga API client taqdim etilganda Paid Services talab qiladi. Taxmin bilan forma yuborilmaydi.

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
- [x] Privacy Policy va tashqi account deletion sahifalari Render static site uchun repo’da joylashtirildi; deploy/live URL tekshiruvi yakuniy tasdiqdan oldin bajariladi.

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
| Privacy policy | 18+ va provider/data-flow bandlari yangilandi; public site deploy tekshiruvi kerak |
| Data Safety | Kod/live DB/log audit va tayyor deklaratsiya mavjud; Gemini Billing holati va Play Console submit pending |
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
