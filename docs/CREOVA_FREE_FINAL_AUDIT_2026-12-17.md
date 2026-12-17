# CREOVA — bepul xavfsizlik va interfeys yakuniy auditi

Sana: 2026-12-17  
Branch: main  
Bazaviy commit: da7aa6cd2b13781d397af4f2148424926e5cbc2d

## 1. Coin xavfsizligi

- Edge Function Bearer token orqali foydalanuvchini tekshiradi.
- coin-operation faqat charge va refund amallarini qabul qiladi.
- Refund faqat foydalanuvchining o‘z generation_history yozuvi failed yoki cancelled bo‘lganda so‘raladi.
- DB RPC dastlabki generation debit, aynan mos summa va takroriy refundni tekshiradi.
- Bir generation uchun takroriy debit/refund ikkinchi marta balansni o‘zgartirmaydi.
- DB RPC SECURITY DEFINER, bo‘sh search_path va service-role tekshiruviga ega.
- Mobil klient summa uchun safe integer va bo‘sh bo‘lmagan reference ID talab qiladi.
- Edge Function faqat JSON number qabul qiladi; "100" kabi matn endi rad etiladi.

### Supabase rollback sinovi
Mavjud wallet bilan tranzaksiya ichida quyidagilar tekshirildi va test oxirida barcha yozuvlar rollback qilindi:
1. Dastlabki 1 coin debit.
2. Bir xil reference bilan takroriy debit.
3. Xuddi shu reference uchun boshqa summa bilan retry rad etilishi.
4. Nol summa rad etilishi.
5. Noto‘g‘ri transaction type va reason rad etilishi.
6. Balansdan katta debit rad etilishi.
7. Dastlabki debit bo‘lmagan refund rad etilishi.
8. Original debit summasiga mos kelmaydigan refund rad etilishi.
9. Takroriy refund ikkinchi marta coin qo‘shmasligi.

Haqiqiy wallet balansi o‘zgartirilmadi. Haqiqiy Paddle to‘lovi amalga oshirilmadi.

## 2. Interfeys va navigatsiya auditi

Avtomatik audit Expo Router fayllari, app/_layout.tsx Stack deklaratsiyalari va literal router.push/replace/navigate/href manzillarini tekshiradi.

| Ekran | Tekshirilgan vazifa |
|---|---|
| Login / Register | Kirish, ro‘yxatdan o‘tish, validatsiya va xabarlar |
| Forgot / Reset Password | Email tiklash, deep-link sessiyasi va yangi parol |
| Dashboard | 7 AI yo‘nalishi, profil, coin shop va sozlamalar |
| Profile | Profilni saqlash, wallet balansi va coin shop |
| Settings | Mavzu, bildirishnoma va logout |
| Coin Shop | Paketlar va Sandbox haqida ochiq ogohlantirish |
| AI Chat | O‘zgartirilmadi; Chat jadvallari/policies ham tegilmagan |
| AI Code / Code Studio | Developer Agent va route alias |
| AI Image | Prompt, loading, xato va rasm preview |
| AI Video | Davomiylik, format, SRT subtitr, navbat holati |
| AI Music | Prompt va audio playback |
| AI Voice | 30 ta ovoz, gender/age uslub tanlovi va playback |
| AI Vision / Vision Studio | Galereya, kamera, preview va tahlil |
| General Assistant | Hozircha placeholder; asosiy Chat route’i emas |

### Tuzatilgan UI xatosi
components/BottomNavigation.tsx dagi Home, AI, Profile va Settings tugmalarida onPress yo‘q edi. Endi tegishli route’larga o‘tadi, accessibility label va kamida 44 px bosish balandligi mavjud.

### Sinov chegarasi
CI statik route/navigatsiyani, TypeScript, ESLint, unit va Deno testlarini tekshiradi. Bu haqiqiy Android telefonda tugmalarni bosib ko‘rish o‘rnini bosmaydi. Kamera/galereya ruxsatlari, audio, ekran o‘lchamlari va deep-link’lar qurilmada qo‘lda yakuniy tekshirilishi kerak.

## 3. Ishga tushirish va tekshirish

Talablar: Node.js >=22.13.0, npm va Deno 2.x.

~~~bash
npm ci
npm run validate:i18n
npm run audit:navigation
npm run typecheck
npm run lint
npm test -- --runInBand
deno test supabase/functions/_shared/
cd workers/video-renderer && npm test
~~~

Android release build main branchga push qilinganda GitHub Actions orqali boshlanadi. APK artifact faqat Android job muvaffaqiyatli tugagandan keyin mavjud bo‘ladi.

GitHub Actions uchun public build sozlamalari:
- EXPO_PUBLIC_SUPABASE_URL
- EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY

Service-role key, Paddle secret, provider API key va renderer secret mobil ilovaga yoki EXPO_PUBLIC_* o‘zgaruvchilariga kiritilmasligi kerak.

## 4. Bepul rejim cheklovlari

- Paddle Sandbox holatida; real to‘lovlar yoqilmagan.
- VIDEO_STUDIO_ENABLED=false va VOICE_GENERATION_ENABLED=false saqlanadi.
- Haqiqiy AI video/ovoz va avtomatik STT/translation provider xarajatini talab qiladi.
- Yakuniy MP4 birlashtirish uchun doimiy renderer hostingi kerak; GCP/hosting yoqilmadi.
- Supabase Free’da har bir video obyekt 200 MiB bilan cheklangan; 5 GiB foydalanuvchi kvotasi bu alohida limitni oshirmaydi.
- Leaked Password Protection Supabase Pro talab qiladi.
- Security Advisor anonymous-policy bo‘yicha ayrim heuristik ogohlantirishlarni ko‘rsatadi. Oldingi JWT sinovlarida anonymous foydalanuvchi coin/wallet ma’lumotlarini ko‘ra olmasligi tekshirilgan. Chat siyosatlari o‘zgartirilmadi.
- general-assistant route placeholder; asosiy Chat route’i /ai-chat.

## 5. Xulosa

Coin server validatsiyasi qat’iylashtirildi, Deno testlari qo‘shildi, navigatsiya auditi CI’ga kiritildi, BottomNavigation tugmalari tuzatildi, README Expo SDK 58 va yangi tekshiruv komandalariga moslandi.

Bu bepul kod va xavfsizlik auditi. Pullik providerlar, real Paddle to‘lovlari, doimiy video hosting va fizik telefondagi yakuniy sinovlar bajarilmadi.
