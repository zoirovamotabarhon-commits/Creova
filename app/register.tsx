import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";

import { register, resendSignupConfirmation } from "../services/auth";
import { LANGUAGES, setLanguage, type SupportedLanguageCode } from "../i18n";
import { validateEmail, validatePassword, validatePasswordMatch } from "../utils/validators";
import { useTranslation } from "react-i18next";

type FieldErrors = {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  form?: string;
};

type SignUpResult = {
  user?: { identities?: unknown[] | null } | null;
  session?: unknown | null;
};

export default function RegisterScreen() {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguageCode | null>(null);
  const [languageModalVisible, setLanguageModalVisible] = useState(false);
  const [languageSearch, setLanguageSearch] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const passwordChecks = useMemo(() => ({
    length: password.length >= 8,
    mixed: /[A-Za-zА-Яа-яЁё]/.test(password) && /\d/.test(password),
  }), [password]);

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!name.trim()) next.name = "Ismingizni kiriting.";
    else if (name.trim().length > 80) next.name = "Ism 80 belgidan oshmasligi kerak.";
    if (!email.trim()) next.email = "Email manzilini kiriting.";
    else if (!validateEmail(email.trim())) next.email = "Email manzili noto‘g‘ri ko‘rinmoqda.";
    if (!validatePassword(password)) next.password = "Parol kamida 8 ta belgidan iborat bo‘lishi kerak.";
    if (!validatePasswordMatch(password, confirmPassword)) next.confirmPassword = "Parollar bir xil emas.";
    if (!selectedLanguage) next.form = "Davom etish uchun ilova tilini tanlang.";
    setErrors(next);
    setTouched({ name: true, email: true, password: true, confirmPassword: true });
    return Object.keys(next).length === 0;
  };

  const handleResendConfirmation = async () => {
    if (resending || !registeredEmail) return;
    setResending(true);
    setResendMessage("");
    try {
      const result = await resendSignupConfirmation(registeredEmail);
      setResendMessage(result.success ? "Tasdiqlash xati qayta yuborildi. Emailingizni tekshiring." : "Xatni yuborib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.");
    } catch {
      setResendMessage("Xatni yuborib bo‘lmadi. Internet aloqasini tekshiring.");
    } finally {
      setResending(false);
    }
  };

  const handleRegister = async () => {
    if (loading || !validate()) return;
    setLoading(true);
    setErrors({});
    try {
      const languageCode = selectedLanguage;
      if (!languageCode) { setErrors({ form: "Davom etish uchun ilova tilini tanlang." }); return; }
      const result = await register(name.trim(), email.trim().toLowerCase(), password, languageCode);
      if (!result.success) {
        const message = result.message || "";
        const lower = message.toLowerCase();
        let friendly = "Ro‘yxatdan o‘tib bo‘lmadi. Ma’lumotlarni tekshirib, qayta urinib ko‘ring.";
        if (lower.includes("already") || lower.includes("registered") || lower.includes("exists")) {
          friendly = "Bu email bilan hisob mavjud. Kirish sahifasidan foydalaning yoki parolni tiklang.";
        } else if (lower.includes("password") || lower.includes("weak")) {
          friendly = "Parol xavfsizlik talablariga mos emas. Boshqa, kuchliroq parol kiriting.";
        } else if (lower.includes("network") || lower.includes("fetch")) {
          friendly = "Internet aloqasi uzildi. Ulanishni tekshirib, qayta urinib ko‘ring.";
        }
        setErrors({ form: friendly });
        return;
      }

      await setLanguage(languageCode);
      const data = (result.data ?? {}) as SignUpResult;
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrors({ form: "Bu email bilan hisob avvaldan mavjud. Kirish yoki parolni tiklash bo‘limiga o‘ting." });
        return;
      }
      if (data.session) {
        router.replace("/dashboard");
        return;
      }
      setRegisteredEmail(email.trim().toLowerCase());
      setShowConfirmation(true);
    } catch {
      setErrors({ form: "Kutilmagan xatolik yuz berdi. Internet aloqasini tekshirib, qayta urinib ko‘ring." });
    } finally {
      setLoading(false);
    }
  };

  if (showConfirmation) {
    return (
      <View style={styles.container}>
        <View style={styles.confirmation}>
          <View style={styles.mailIcon}><Text style={styles.mailIconText}>✉</Text></View>
          <Text style={styles.brand}>CREOVA</Text>
          <Text style={styles.title}>{t("registerUi.confirmEmail", "Confirm your email")}</Text>
          <Text style={styles.subtitle}>
            {t("registerUi.confirmEmailText", "We sent a confirmation link to your email to activate your account.")}
          </Text>
          <View style={styles.emailPill}><Text style={styles.emailPillText}>{registeredEmail}</Text></View>
          <Text style={styles.helper}>
            {t("registerUi.spamHint", "If you do not see the email, check your Spam folder. After confirming, return to CREOVA and sign in.")}
          </Text>
          <Pressable style={styles.primaryButton} onPress={() => router.replace("/login")}>
            <Text style={styles.primaryButtonText}>{t("registerUi.goToLogin", "Go to sign in")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const fieldError = (key: keyof FieldErrors) => touched[key] ? errors[key] : undefined;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>C</Text></View>
          <Text style={styles.brand}>CREOVA</Text>
          <Text style={styles.title}>{t("registerUi.title", "Create a new account")}</Text>
          <Text style={styles.subtitle}>{t("registerUi.subtitle", "Start using AI features")}</Text>

          <Text style={styles.label}>{t("registerUi.name", "Name")}</Text>
          <TextInput
            style={[styles.input, fieldError("name") && styles.inputError]}
            placeholder={t("registerUi.namePlaceholder", "Your name")}
            placeholderTextColor="#8290A8"
            value={name}
            onChangeText={(v) => { setName(v); setErrors((p) => ({ ...p, name: undefined, form: undefined })); }}
            onBlur={() => setTouched((p) => ({ ...p, name: true }))}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={80}
            editable={!loading}
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            accessibilityLabel="Ism"
          />
          {fieldError("name") ? <Text style={styles.fieldError}>{fieldError("name")}</Text> : null}

          <Text style={styles.label}>{t("registerUi.languageRequired", "App language * (required)")}</Text>
          <Pressable
            style={[styles.input, styles.languagePicker, errors.form && !selectedLanguage && styles.inputError]}
            onPress={() => setLanguageModalVisible(true)}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Ilova tilini tanlash"
          >
            <Text style={selectedLanguage ? styles.languageSelected : styles.languagePlaceholder}>
              {selectedLanguage
                ? LANGUAGES.find((item) => item.code === selectedLanguage)?.nativeName
                : t("registerUi.selectLanguage", "Choose one of 48 languages")}
            </Text>
            <Text style={styles.languageChevron}>⌄</Text>
          </Pressable>
          {!selectedLanguage && errors.form ? <Text style={styles.fieldError}>Til tanlash majburiy.</Text> : null}

          <Modal visible={languageModalVisible} animationType="slide" onRequestClose={() => setLanguageModalVisible(false)}>
            <View style={styles.languageModal}>
              <Text style={styles.languageModalTitle}>{t("languageUi.title", "Choose app language")}</Text>
              <TextInput
                style={styles.input}
                value={languageSearch}
                onChangeText={setLanguageSearch}
                placeholder={t("languageUi.search", "Search languages...")}
                placeholderTextColor="#8290A8"
              />
              <FlatList
                data={LANGUAGES.filter((item) => (item.name + " " + item.nativeName).toLowerCase().includes(languageSearch.toLowerCase()))}
                keyExtractor={(item) => item.code}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <Pressable style={styles.languageOption} onPress={() => {
                    setSelectedLanguage(item.code as SupportedLanguageCode);
                    setErrors((p) => ({ ...p, form: undefined }));
                    setLanguageModalVisible(false);
                    setLanguageSearch("");
                  }}>
                    <Text style={styles.languageOptionText}>{item.nativeName} — {item.name}</Text>
                    <Text style={styles.languageCheck}>{selectedLanguage === item.code ? "✓" : ""}</Text>
                  </Pressable>
                )}
              />
              <Pressable style={styles.languageClose} onPress={() => setLanguageModalVisible(false)}>
                <Text style={styles.primaryButtonText}>{t("common.cancel", "Close")}</Text>
              </Pressable>
            </View>
          </Modal>

          <Text style={styles.label}>Email</Text>
          <TextInput
            ref={emailRef}
            style={[styles.input, fieldError("email") && styles.inputError]}
            placeholder="name@example.com"
            placeholderTextColor="#8290A8"
            value={email}
            onChangeText={(v) => { setEmail(v); setErrors((p) => ({ ...p, email: undefined, form: undefined })); }}
            onBlur={() => setTouched((p) => ({ ...p, email: true }))}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            autoComplete="email"
            editable={!loading}
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            accessibilityLabel="Email"
          />
          {fieldError("email") ? <Text style={styles.fieldError}>{fieldError("email")}</Text> : null}

          <Text style={styles.label}>{t("authUi.password", "Password")}</Text>
          <View style={[styles.passwordWrap, fieldError("password") && styles.inputError]}>
            <TextInput
              ref={passwordRef}
              style={styles.passwordInput}
              placeholder={t("registerUi.passwordPlaceholder", "At least 8 characters")}
              placeholderTextColor="#8290A8"
              value={password}
              onChangeText={(v) => { setPassword(v); setErrors((p) => ({ ...p, password: undefined, confirmPassword: undefined, form: undefined })); }}
              onBlur={() => setTouched((p) => ({ ...p, password: true }))}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
              editable={!loading}
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              accessibilityLabel="Parol"
            />
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={showPassword ? "Parolni yashirish" : "Parolni ko‘rsatish"}>
              <Text style={styles.showPassword}>{showPassword ? t("registerUi.hidePassword", "Hide") : t("registerUi.showPassword", "Show")}</Text>
            </Pressable>
          </View>
          <View style={styles.passwordHints}>
            <Text style={[styles.hint, passwordChecks.length && styles.hintOk]}>{passwordChecks.length ? "✓" : "○"} Kamida 8 ta belgi</Text>
            <Text style={[styles.hint, passwordChecks.mixed && styles.hintOk]}>{passwordChecks.mixed ? "✓" : "○"} Harf va raqam ishlatish tavsiya etiladi</Text>
          </View>
          {fieldError("password") ? <Text style={styles.fieldError}>{fieldError("password")}</Text> : null}

          <Text style={styles.label}>{t("registerUi.confirmPassword", "Confirm password")}</Text>
          <View style={[styles.passwordWrap, fieldError("confirmPassword") && styles.inputError]}>
            <TextInput
              ref={confirmRef}
              style={styles.passwordInput}
              placeholder={t("registerUi.confirmPasswordPlaceholder", "Enter password again")}
              placeholderTextColor="#8290A8"
              value={confirmPassword}
              onChangeText={(v) => { setConfirmPassword(v); setErrors((p) => ({ ...p, confirmPassword: undefined, form: undefined })); }}
              onBlur={() => setTouched((p) => ({ ...p, confirmPassword: true }))}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              editable={!loading}
              returnKeyType="done"
              onSubmitEditing={handleRegister}
              accessibilityLabel="Parolni tasdiqlash"
            />
            <Text style={styles.matchMark}>
              {confirmPassword.length > 0 ? (password === confirmPassword ? "✓" : "…") : ""}
            </Text>
          </View>
          {fieldError("confirmPassword") ? <Text style={styles.fieldError}>{fieldError("confirmPassword")}</Text> : null}

          {errors.form ? (
            <View style={styles.formErrorBox}>
              <Text style={styles.formError}>{errors.form}</Text>
              {errors.form.includes("hisob") || errors.form.includes("email") ? (
                <Pressable onPress={() => router.push("/login")}><Text style={styles.errorLink}>Kirish yoki parolni tiklash</Text></Pressable>
              ) : null}
            </View>
          ) : null}

          <Pressable
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={loading}
            accessibilityRole="button"
          >
            {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Hisob yaratish</Text>}
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Hisobingiz bormi?</Text>
            <Pressable onPress={() => router.replace("/login")} disabled={loading}>
              <Text style={styles.footerLink}> Kirish</Text>
            </Pressable>
          </View>
          <Text style={styles.secureNote}>{t("registerUi.secureNote", "Your information is stored securely.")}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#080F20" },
  scrollContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 22, paddingVertical: 28 },
  content: { width: "100%", maxWidth: 480, alignSelf: "center" },
  brandMark: { width: 54, height: 54, borderRadius: 18, alignSelf: "center", alignItems: "center", justifyContent: "center", backgroundColor: "#172B52", borderWidth: 1, borderColor: "#315B9C", marginBottom: 10 },
  brandMarkText: { color: "#8AB4FF", fontSize: 30, fontWeight: "900" },
  brand: { color: "#EAF1FF", fontSize: 17, fontWeight: "800", letterSpacing: 4, textAlign: "center" },
  title: { color: "#FFFFFF", fontSize: 26, fontWeight: "800", textAlign: "center", marginTop: 22 },
  subtitle: { color: "#9BAAC4", fontSize: 14, textAlign: "center", lineHeight: 21, marginTop: 8, marginBottom: 22 },
  label: { color: "#D8E2F4", fontSize: 13, fontWeight: "700", marginBottom: 7, marginTop: 13 },
  input: { height: 54, borderWidth: 1, borderColor: "#263854", borderRadius: 14, paddingHorizontal: 15, backgroundColor: "#111D32", color: "#FFFFFF", fontSize: 15 },
  passwordWrap: { minHeight: 54, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#263854", borderRadius: 14, paddingHorizontal: 14, backgroundColor: "#111D32" },
  passwordInput: { flex: 1, minHeight: 52, color: "#FFFFFF", fontSize: 15, paddingVertical: 8 },
  showPassword: { color: "#8AB4FF", fontSize: 12, fontWeight: "700", paddingLeft: 8 },
  matchMark: { color: "#72D6A0", fontSize: 18, fontWeight: "800", paddingLeft: 8 },
  inputError: { borderColor: "#F87171" },
  fieldError: { color: "#FDA4AF", fontSize: 12, marginTop: 5 },
  languagePicker: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 15 },
  languageSelected: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  languagePlaceholder: { color: "#8290A8", fontSize: 15 },
  languageChevron: { color: "#8AB4FF", fontSize: 22 },
  languageModal: { flex: 1, backgroundColor: "#080F20", paddingTop: 54, paddingHorizontal: 22 },
  languageModalTitle: { color: "#FFFFFF", fontSize: 23, fontWeight: "800", marginBottom: 20 },
  languageOption: { minHeight: 56, borderBottomWidth: 1, borderBottomColor: "#263854", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  languageOptionText: { color: "#FFFFFF", fontSize: 15 },
  languageCheck: { color: "#72D6A0", fontSize: 18, fontWeight: "800" },
  languageClose: { minHeight: 50, marginVertical: 16, borderRadius: 12, backgroundColor: "#24344F", alignItems: "center", justifyContent: "center" },
  passwordHints: { gap: 4, marginTop: 8 },
  hint: { color: "#8290A8", fontSize: 11 },
  hintOk: { color: "#72D6A0" },
  primaryButton: { minHeight: 54, borderRadius: 14, backgroundColor: "#3478F6", alignItems: "center", justifyContent: "center", marginTop: 24, shadowColor: "#3478F6", shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  buttonDisabled: { opacity: 0.65 },
  primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  formErrorBox: { marginTop: 16, padding: 12, borderRadius: 12, backgroundColor: "#3A1D2A", borderWidth: 1, borderColor: "#713449" },
  formError: { color: "#FECACA", fontSize: 13, lineHeight: 19 },
  errorLink: { color: "#93C5FD", fontSize: 13, fontWeight: "700", marginTop: 8 },
  footerRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 22 },
  footerText: { color: "#A6B3C9", fontSize: 13 },
  footerLink: { color: "#8AB4FF", fontSize: 13, fontWeight: "800" },
  secureNote: { color: "#62728C", fontSize: 11, textAlign: "center", marginTop: 18 },
  confirmation: { flex: 1, justifyContent: "center", alignItems: "center", padding: 26 },
  mailIcon: { width: 74, height: 74, borderRadius: 25, backgroundColor: "#172B52", borderWidth: 1, borderColor: "#315B9C", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  mailIconText: { color: "#8AB4FF", fontSize: 34 },
  emailPill: { backgroundColor: "#111D32", borderWidth: 1, borderColor: "#263854", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, marginTop: 18, maxWidth: "100%" },
  emailPillText: { color: "#DCE8FF", fontWeight: "700", fontSize: 14 },
  helper: { color: "#8E9DB5", textAlign: "center", fontSize: 13, lineHeight: 20, marginTop: 18 },
  resendButton: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 12, paddingHorizontal: 10 },
  resendText: { color: "#8AB4FF", fontSize: 13, fontWeight: "700" },
  resendMessage: { color: "#72D6A0", textAlign: "center", fontSize: 12, marginTop: 14 },
});
