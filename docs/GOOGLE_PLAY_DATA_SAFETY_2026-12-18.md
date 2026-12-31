# CREOVA AI — Google Play Data Safety deklaratsiyasi (ishchi yakuniy nusxa)

Sana: 2026-12-18  
Package: `com.creova.app`  
Repo: `zoirovamotabarhon-commits/Creova`, branch `main`  
Supabase project: `krlvzkfevvgorhwaplcb`

## 1. Tekshiruvda aniqlangan real data flow

Kod va live Supabase holatida quyidagilar tasdiqlandi:

- Supabase Auth’da email va foydalanuvchi UUID; `profiles` jadvalida ism/email.
- `generation_history`, coin/wallet jadvallari, `video_studio_jobs` va unga tegishli klip yozuvlari foydalanuvchi ID, prompt, tur, holat, vaqt va natija URL/metadata saqlaydi.
- Private Storage bucket’lar: `generation-assets`, `videos`, `chat-files`. Foydalanuvchi fayllari yo‘li UUID bilan boshlanadi. `chat-files` faqat account-erasure uchun ham ko‘rib chiqildi; Chat xatti-harakati va jadvallari o‘zgartirilmadi.
- Ilova dependency va kodida foto/video/audio, document picker va chat fayl biriktirish oqimlari mavjud.
- Edge Function gateway loglarida IP manzili, user-agent, taxminiy shahar/hudud/mamlakat va so‘rov vaqt belgilari ko‘rinadi. Bu GPS koordinatasi emas.
- Deployed Edge Function kodida Gemini API (prompt, rasm, audio, video va transkripsiya), Google Cloud Translation (subtitr matni), Render (video render), Paddle (coin checkout) integratsiyalari mavjud. Bundan tashqari, ilova 48 tilning ayrim JSON fayllarida inglizcha fallback qiymatlarini aniqlab, tanlangan til uchun UI matnlarini gemini-chat orqali dinamik tarjima qiladi va natijani qurilmada keshlaydi.
- content-ai-draft funksiyasida OpenAI va Anthropic API provayderlari bor; ular CONTENT_AI_ENABLED va provider konfiguratsiyasiga bog‘liq. Supabase MCP bu secret qiymatlarini ko‘rsatmaydi; oxirgi 24 soatda bu endpoint chaqirilgani kuzatilmadi va content_items jadvali bo‘sh. Agar flag yoqilgan bo‘lsa, prompt/script/title/description kabi kontent ushbu tanlangan provayderga uzatiladi va Data Safety inventarida aks etishi shart.
- YouTube OAuth/upload Edge Function’lari ACTIVE. OAuth refresh token AES-GCM bilan shifrlanib youtube_connections jadvalida saqlanadi. Upload kodi confirmed: true talab qiladi, faqat foydalanuvchining o‘ziga tegishli yakunlangan videoni oladi va YouTube’ga privacyStatus: private bilan yuklaydi. Hozir youtube_connections, youtube_oauth_states va content_items jadvallarida 0 ta yozuv, so‘nggi 24 soatda YouTube endpointlariga 0 ta chaqiruv bor — demak, bu oqimning real kanal bilan ishlashi hali tasdiqlanmagan.
- YouTube’ga aniq upload tugmasi orqali yuborish Google Play’ning user-initiated action istisnosiga tushishi mumkin; bu istisno faqat foydalanuvchi aynan shu transferni kutishi va boshlashi sharti bilan qo‘llanadi. Videoning o‘zi va unga biriktirilgan metadata baribir data collection inventarida qoladi.
- Tekshirilgan mobil dependency ro‘yxatida reklama yoki analytics SDK aniqlanmadi. Bu boshqa server/provider loglari yo‘qligini isbotlamaydi.
- So‘nggi 24 soatlik Supabase Edge loglarining agregat ko‘rinishida faqat `video-studio-worker` endpointi chaqirilgan; bu tarixiy trafik bo‘yicha kuzatuv, boshqa funksiyalar butunlay o‘chirilganini isbotlamaydi.

## 2. Play Console’da kiritiladigan ma’lumot turlari

| Google Play data type | Deklaratsiya | Maqsad | Majburiylik / izoh |
|---|---|---|---|
| Personal info — Email address | Collected | Account management | Hisob yaratish/kirish uchun zarur |
| Personal info — User IDs | Collected | Account management, app functionality | Auth UUID va hisobga bog‘liq yozuvlar |
| Personal info — Name | Collected (agar profilga kiritilsa) | Account management | Foydalanuvchi ixtiyoriy kiritadi |
| Messages | Collected | App functionality | Ilovadagi suhbat/xabar mazmuni |
| Photos and videos | Collected | App functionality | Yuklangan va yaratilgan rasm/video; foydalanuvchi funksiya ishlatganda |
| Audio files | Collected | App functionality | Ovozli fayl, transkripsiya uchun audio, yaratilgan ovoz/musiqa |
| Files and docs | Collected | App functionality | Foydalanuvchi tanlab biriktirgan hujjat/fayl |
| Other user-generated content | Collected | App functionality | Promptlar, subtitr matni, transkript va yaratilgan matn |
| App interactions | Collected | App functionality, fraud prevention/security | Generatsiya turi/holati, coin sarfi va ilova amallari |
| Financial info — Purchase history | Collected | App functionality, fraud prevention/security | Coin paketi, tranzaksiya/event ID, xarid holati; karta raqami/CVC CREOVA DB’da saqlanmaydi |
| Diagnostics | Collected | App functionality, fraud prevention/security | Xato va server/edge diagnostika loglari; reklama analytics’i emas |
| Location — Approximate location | Collected | App functionality, security | IP’dan provider loglarida taxminiy shahar/hudud/mamlakat; GPS/precise location emas |

**Hozircha deklaratsiya qilinmaydigan turlar:** precise location/GPS, contacts, calendar, health/fitness, payment card number/CVC, advertising ID. Kod auditida bularni yig‘ish oqimi topilmadi.

## 3. Data sharing — muhim shartli band

Google Play “sharing” ta’rifida ishlab chiquvchi ko‘rsatmasi bilan faqat uning nomidan ishlovchi service provider’ga uzatish istisno hisoblanadi. Biroq provayder ma’lumotdan o‘z mahsulotini yaxshilash yoki mustaqil maqsadlarda foydalansa, bu istisnoga kirmasligi mumkin.

- Supabase — auth/database/storage hosting provider.
- Render — video worker/render hosting provider.
- Google Cloud Translation — tarjima service provider.
- Paddle — checkout/payment processor; checkout foydalanuvchi tashabbusi bilan ochiladi.
- OpenAI va Anthropic — content-ai-draft funksiyasidagi shartli providerlar. CONTENT_AI_ENABLED holati va provider tanlovi tekshirilmaguncha ularni amalda ishlatilayotgan provider deb tasdiqlab bo‘lmaydi; feature yoqilgan bo‘lsa, kontent matnlari ushbu API’lardan biriga uzatilishi mumkin.
- YouTube — foydalanuvchi tasdiqlagan upload manzili. Google Play qoidalarida aniq user-initiated action va oqilona kutiladigan transfer “sharing”dan istisno bo‘lishi mumkin; bu avtomatik istisno emas, app ichidagi tasdiq va UX mos bo‘lishi shart.
- Google Gemini — **billing holatiga bog‘liq**:
  - Unpaid/free-tier API kvotasida Google yuborilgan promptlar, fayllar va javoblardan o‘z mahsulotlarini yaxshilash uchun foydalanishi va inson tekshiruvchilari ularni ko‘rib chiqishi mumkin. Bunday holatda Gemini’ga uzatiladigan tegishli user-content turlari uchun **Shared = Yes** deb hisoblash kerak.
  - Faol Cloud Billing bilan Paid Services rejimida Google prompt/javoblardan mahsulotlarni yaxshilash uchun foydalanmasligini va Data Processing Addendum asosida ishlashini bildiradi. Agar provayder faqat CREOVA ko‘rsatmasi bo‘yicha ishlasa, Google Play service-provider istisnosi qo‘llanishi mumkin; **Shared = No**.
  - Google shartlari EEA, Shveytsariya va Buyuk Britaniya foydalanuvchilariga API client taqdim etilganda Paid Services talab qiladi.

**Hozirgi ehtiyotkor qaror:** 2026-12-17 dagi oxirgi Google Cloud Console ko‘rinishida $300 sinov krediti / “No billing during trial” va “Create Gemini API key” varianti ko‘ringan; faol Cloud Billing yoki Gemini key aynan Paid Services project’ga bog‘langanligi tasdiqlanmagan. Shuning uchun hozircha Gemini’ga yuboriladigan Messages, Photos and videos, Audio files, Files and docs va Other user-generated content uchun **Shared = Yes** deb deklaratsiya qilish — xavfsiz ishchi javob. Faqat Google Cloud Console’da API key bog‘langan project’ning faol Cloud Billing’i tasdiqlansa va Paid Services shartlari qo‘llanishi aniqlansa, “Shared = No” variantini qayta baholash mumkin. Supabase MCP secret qiymatlari yoki Google Cloud billing statusini ko‘rsatmaydi. CREOVA pullik API xarajatini ruxsatsiz yoqmaydi.

## 4. Security / retention / deletion javoblari

- **Data encrypted in transit:** Yes — tekshirilgan Supabase, Google, Paddle va Render API manzillari HTTPS/TLS ishlatadi. Release traffic’da yakuniy tekshiruv saqlansin.
- **Data deletion request mechanism:** Yes — in-app Settings → “Hisobni butunlay o‘chirish” va tashqi web sahifa mavjud.
- **Account deletion scope:** Supabase Auth foydalanuvchisi, unga FK orqali bog‘langan app yozuvlari, local Paddle idempotency event yozuvi va foydalanuvchi UUID papkasidagi `generation-assets`, `videos`, `chat-files` obyektlari o‘chiriladi.
- **Paddle records:** CREOVA’dagi idempotency ledger o‘chiriladi; Paddle merchant tizimidagi mustaqil moliyaviy/tranzaksiya yozuvlari Paddle va qonuniy retention talablariga bo‘ysunadi.
- **Backups/provider logs:** Supabase/Google/Render/Paddle zaxira nusxalari va operatsion/xavfsizlik loglari provayder retention siyosati yoki qonuniy talablariga ko‘ra saqlanishi mumkin. CREOVA ularning aniq kunlik muddatini ushbu auditda tasdiqlay olmadi.
- **Primary app data retention:** hisob faol bo‘lgan muddatda; o‘chirish so‘rovi bajarilganda primary account/app data va user-scoped Storage fayllari o‘chiriladi.

## 5. O‘zgartirilgan va deploy qilingan ishlar

- `delete-account` Edge Function: storage’dagi foydalanuvchi fayllarini papkalar bo‘yicha o‘chirish, Paddle event ledger FK blokini bartaraf etish va Auth user’ni oxirida o‘chirish tartibi qo‘shildi.
- Supabase’da `delete-account` Edge Function version **10**, ACTIVE, `verify_jwt=true` deploy qilindi.
- Ilova Settings sahifasiga Maxfiylik siyosati havolasi va qayta tasdiqlanadigan account deletion tugmasi qo‘shildi; muvaffaqiyatli o‘chirishdan so‘ng local session tozalanadi.
- Privacy Policy yangilandi: https://creova-privacy-policy.onrender.com/\n- Tashqi account deletion sahifasi: https://creova-privacy-policy.onrender.com/delete-account.html\n- Render static site’ning eng so‘nggi deploy’i API’da `live` deb tasdiqlandi; web fetch orqali kontentni mustaqil ochish bu sessiyada tekshirilmagan.
- Chat funksiyasi, Chat Edge Functions, Chat jadvallari va Chat RLS siyosatlari o‘zgartirilmadi. Account deletion paytida faqat shu foydalanuvchining chat fayllari ham boshqa media bilan birga tozalanadi.

## 6. Play Console uchun aniq holat

| Band | Holat |
|---|---|
| Data type inventory | Asosiy turlar kod + live DB + loglar bilan solishtirildi; OpenAI/Anthropic flag holati va YouTube live OAuth/upload hali tekshirilmagan |
| Account deletion in-app | Kodga qo‘shildi; yangi Android build va qurilma E2E sinovi kerak |
| External deletion URL | Repo’da yaratildi; Render deploy/live URL tekshiruvi kerak |
| Privacy policy | Yangilandi; Render deploy/live URL tekshiruvi kerak |
| Encryption in transit | Kod endpointlari HTTPS; release trafik tasdig‘i qolgan |
| Gemini “Shared” javobi | Google Cloud Billing holati noma’lum — yakuniy deklaratsiyani bloklaydi |
| Content AI provider’lari | OpenAI/Anthropic kodda mavjud, CONTENT_AI_ENABLED holati MCP orqali tasdiqlanmadi |
| YouTube upload | Kod user-confirmed private upload talab qiladi; live kanal ulanishi va real upload hali sinovdan o‘tmagan |
| Play Console Data Safety form | Play Console’da operator tomonidan yuborilishi kerak |
| Target audience / content rating | Operator qarori 18+; Play Console qiymatlari bilan yakuniy moslashtirish kerak |

## 7. Google Play Data Safety’da javob berish uchun qoida

- Hozirgi tasdiqlangan holat bo‘yicha Paid Services isbotlanmagan: Gemini’ga yuboriladigan Messages, Photos and videos, Audio files, Files and docs va Other user-generated content uchun Shared = Yes deb tayyorlang; Google’ning mahsulotni yaxshilash va inson ko‘rigi shartlarini oshkor qiling.
- Agar Gemini API **Paid Services** bo‘lsa va barcha provayderlar faqat CREOVA ko‘rsatmasi bilan ishlasa: Gemini/hosting provayder uzatishlari uchun service-provider istisnosini qo‘llash mumkin; Shared = No.
- Google Cloud Billing holati aniqlanmaguncha ikkinchi variantni tanlamang.

## Rasmiy manbalar

- [Google Play — Data safety form](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Google Play — Account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Google Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms)
- [Supabase — Delete Storage objects](https://supabase.com/docs/guides/storage/management/delete-objects)


## 8. 2026-12-23 qo‘shimcha live API tekshiruvi

- Supabase’da YouTube connection/state va content item yozuvlari hozircha yo‘q; YouTube Edge Function’lari deploy qilingan bo‘lsa-da, real OAuth va upload natijasi yo‘q.
- content-ai-draft kodida OpenAI/Anthropic integratsiyasi bor; feature flag qiymati va API secret mavjudligi bu audit vositalarida o‘qilmaydi. Shuning uchun bu ikki provider bo‘yicha yakuniy Collected/Shared qarori flag va provider shartlari tasdiqlangandan keyin beriladi.
- Android dependency ro‘yxatida reklama yoki analytics SDK ko‘rinmadi; expo-image-picker, expo-audio va expo-document-picker foydalanuvchi tanlagan media/fayl oqimlarini ta’minlaydi.
- 48 locale faylining statik qamrov auditi: uzbek va rus fayllarida inglizcha bilan bir xil qolgan matnlar juda kam (mos ravishda 8 va 1); ingliz tili source locale. Qolgan 45 locale faylida taxminan 216–227 ta qiymat inglizcha fallback bo‘lib qolgan. Ular runtimeLocaleTranslation orqali tanlangan tilda Gemini API’dan tarjima qilinishi va qurilmada keshlanishi ko‘zda tutilgan; birinchi tarjima uchun internet/Gemini kerak, offline holatda inglizcha fallback ko‘rinishi mumkin. Shu sabab “48 tilning to‘liq statik tarjimasi” deb e’lon qilinmaydi.
- Google Play qoidasi: IP manzilidan taxmin qilingan joylashuv ham approximate location sifatida deklaratsiya qilinadi. User-initiated transfer esa faqat foydalanuvchi aniq boshlagan va kutadigan transfer bo‘lsa sharing istisnosiga tushishi mumkin.

Rasmiy qoida: https://support.google.com/googleplay/android-developer/answer/10787469
