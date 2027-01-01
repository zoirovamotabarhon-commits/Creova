# CREOVA Google Play release checklist

## Repository configuration prepared
- Android application ID: `com.creova.app` (keep unchanged after first Play publication).
- Expo app version: `1.0.0`.
- Initial Android versionCode: `1`; EAS production profile uses remote auto-increment for subsequent store builds.
- EAS production distribution: `store`.
- Android production artifact: Android App Bundle (`.aab`), not APK.
- Production signing is delegated to EAS credentials; never commit a keystore, private key, service-account JSON, or passwords.

## Build prerequisites
1. Add a valid Expo access token as GitHub Actions secret `EXPO_TOKEN`.
2. In the Expo account for project owner `zoirovolim89s-team`, configure/verify Android production credentials and retain a secure backup of the upload keystore and its passwords.
3. Run the **Android Google Play AAB** workflow manually or push a version tag.
4. Confirm the workflow reports success and that `creova-google-play-aab` contains a valid `.aab` file.
5. Keep the upload key consistent with the Play Console app-signing enrollment. If the app already exists in Play Console, use its registered upload key; do not generate a new one casually.

## Play Console items requiring owner verification
- Create/select the app for package `com.creova.app`; package IDs cannot be changed after publication.
- Complete store listing: app name, short/full descriptions, 512x512 icon, feature graphic, phone/tablet screenshots and supported locales.
- Publish a public privacy-policy URL and verify the in-app privacy link.
- Complete Data safety from actual provider/billing configuration, including Gemini billing status and conditional AI providers.
- Complete app access instructions, target audience/age, content rating, ads declaration, and any financial-feature declarations that apply.
- Verify Data deletion/account deletion URL and test the account deletion flow.
- Review Android permissions and Play policy declarations against the generated manifest.
- Test the release build on physical devices, including Samsung Galaxy A14 / Android 15: onboarding language persistence, login/keyboard, Settings, chat, image/video flows, account deletion and network interruption.
- Upload to Internal testing first. Verify install/update, crash-free startup, login, purchase/refund and video generation before staged rollout.

## Not yet verified / external blockers
- EAS `EXPO_TOKEN` availability and production upload-key credentials are not visible from repository configuration.
- No Google Play Console submission or service-account upload is performed by this workflow.
- Store listing, privacy policy publication, Data Safety answers, target audience and content rating require final owner/console confirmation.
- A successful CI build is not a substitute for physical-device and Play Console pre-launch testing.
