import { useRef, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { router } from "expo-router";
import { login, loginWithGoogle } from "../services/auth";
import { useTranslation } from "react-i18next";

export default function LoginScreen() {
  const { t } = useTranslation();
  const passwordInput = useRef<TextInput>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      Alert.alert("CREOVA", !cleanEmail ? t("authUi.emailRequired", "Enter your email address.") : t("authUi.passwordRequired", "Enter your password."));
      return;
    }
    setLoading(true);
    try {
      const result = await login(cleanEmail, password);
      if (!result.success) {
        Alert.alert(t("authUi.loginFailed", "Sign-in failed"), result.message);
        return;
      }
      router.replace("/dashboard");
    } catch (error) {
      Alert.alert(t("common.error", "Error"), error instanceof Error ? error.message : t("authUi.loginUnexpected", "An unexpected error occurred while signing in."));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (loading || googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await loginWithGoogle();
      if (!result.success) Alert.alert(t("authUi.googleFailed", "Google sign-in failed"), result.message);
    } catch (error) {
      Alert.alert("Xatolik", error instanceof Error ? error.message : t("authUi.googleUnexpected", "Google sign-in failed."));
    } finally {
      setGoogleLoading(false);
    }
  };

  const busy = loading || googleLoading;
  return (
    <KeyboardAvoidingView
      style={styles.container}
      // Android already uses windowSoftInputMode="resize" in app.json.
      // Avoid applying a second height adjustment, which can shrink the
      // viewport twice and leave the focused fields behind the keyboard.
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <Text style={styles.logo}>CREOVA</Text>
          <Text style={styles.title}>{t("authUi.loginTitle", "Sign in to your account")}</Text>
          <Text style={styles.subtitle}>{t("authUi.loginSubtitle", "Securely access your CREOVA account")}</Text>
          <Pressable style={[styles.googleButton, busy && styles.disabled]} onPress={handleGoogleLogin} disabled={busy}>
            {googleLoading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.googleText}>{t("authUi.googleLogin", "Continue with Google")}</Text>}
          </Pressable>
          <View style={styles.separator}><View style={styles.line} /><Text style={styles.orText}>{t("authUi.orEmail", "or continue with email")}</Text><View style={styles.line} /></View>
          <TextInput
            style={styles.input}
            placeholder={t("authUi.email", "Email")}
            placeholderTextColor="#8290A8"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => passwordInput.current?.focus()}
            editable={!busy}
          />
          <TextInput
            ref={passwordInput}
            style={styles.input}
            placeholder={t("authUi.password", "Password")}
            placeholderTextColor="#8290A8"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            autoComplete="password"
            returnKeyType="done"
            onSubmitEditing={handleLogin}
            editable={!busy}
          />
          <Pressable style={[styles.button, busy && styles.disabled]} onPress={handleLogin} disabled={busy}>
            {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{t("authUi.login", "Sign in")}</Text>}
          </Pressable>
          <Pressable onPress={() => router.push("/register")} disabled={busy} style={styles.linkButton}>
            <Text style={styles.linkText}>{t("authUi.noAccount", "Don't have an account? Sign up")}</Text>
          </Pressable>
          <Pressable onPress={() => router.push("/forgot-password")} disabled={busy} style={styles.linkButton}>
            <Text style={styles.linkText}>{t("authUi.forgotPassword", "Forgot password?")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#080F20" },
  scrollContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 28 },
  content: { flex: 1, justifyContent: "center", width: "100%", maxWidth: 520, alignSelf: "center" },
  logo: { textAlign: "center", fontSize: 34, fontWeight: "900", letterSpacing: 5, color: "#FFFFFF", marginBottom: 24 },
  title: { fontSize: 27, fontWeight: "800", color: "#FFFFFF", textAlign: "center" },
  subtitle: { marginTop: 8, marginBottom: 26, fontSize: 14, color: "#94A3B8", textAlign: "center" },
  googleButton: { minHeight: 54, borderRadius: 13, backgroundColor: "#24344F", borderWidth: 1, borderColor: "#49617F", alignItems: "center", justifyContent: "center" },
  googleText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  separator: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 22 },
  line: { flex: 1, height: 1, backgroundColor: "#293A54" },
  orText: { color: "#8290A8", fontSize: 12 },
  input: { minHeight: 54, borderWidth: 1, borderColor: "#334155", borderRadius: 12, paddingHorizontal: 16, marginBottom: 14, backgroundColor: "#111D32", color: "#FFFFFF", fontSize: 15 },
  button: { minHeight: 54, borderRadius: 12, backgroundColor: "#3478F6", alignItems: "center", justifyContent: "center", marginTop: 4 },
  disabled: { opacity: 0.6 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  linkButton: { alignItems: "center", marginTop: 18, paddingVertical: 4 },
  linkText: { color: "#8AB4FF", fontSize: 13, textAlign: "center" },
});
