import { useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  StyleSheet, Text, TextInput, View,
} from "react-native";
import { router } from "expo-router";
import { login, loginWithGoogle } from "../services/auth";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      Alert.alert("CREOVA", !cleanEmail ? "Email manzilini kiriting." : "Parolni kiriting.");
      return;
    }
    setLoading(true);
    try {
      const result = await login(cleanEmail, password);
      if (!result.success) {
        Alert.alert("Kirish amalga oshmadi", result.message);
        return;
      }
      router.replace("/dashboard");
    } catch (error) {
      Alert.alert("Xatolik", error instanceof Error ? error.message : "Kirish vaqtida kutilmagan xatolik yuz berdi.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (loading || googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await loginWithGoogle();
      if (!result.success) Alert.alert("Google orqali kirish amalga oshmadi", result.message);
    } catch (error) {
      Alert.alert("Xatolik", error instanceof Error ? error.message : "Google orqali kirish amalga oshmadi.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const busy = loading || googleLoading;
  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.content}>
        <Text style={styles.logo}>CREOVA</Text>
        <Text style={styles.title}>Hisobingizga kiring</Text>
        <Text style={styles.subtitle}>CREOVA akkauntingizga xavfsiz kirish</Text>
        <Pressable style={[styles.googleButton, busy && styles.disabled]} onPress={handleGoogleLogin} disabled={busy}>
          {googleLoading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.googleText}>Google orqali kirish</Text>}
        </Pressable>
        <View style={styles.separator}><View style={styles.line} /><Text style={styles.orText}>yoki email orqali</Text><View style={styles.line} /></View>
        <TextInput style={styles.input} placeholder="Email" placeholderTextColor="#8290A8" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" editable={!busy} />
        <TextInput style={styles.input} placeholder="Parol" placeholderTextColor="#8290A8" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="password" editable={!busy} />
        <Pressable style={[styles.button, busy && styles.disabled]} onPress={handleLogin} disabled={busy}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Kirish</Text>}
        </Pressable>
        <Pressable onPress={() => router.push("/register")} disabled={busy} style={styles.linkButton}>
          <Text style={styles.linkText}>Akkauntingiz yo‘qmi? Ro‘yxatdan o‘ting</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/forgot-password")} disabled={busy} style={styles.linkButton}>
          <Text style={styles.linkText}>Parolni unutdingizmi?</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#080F20" },
  content: { flex: 1, justifyContent: "center", paddingHorizontal: 24, width: "100%", maxWidth: 520, alignSelf: "center" },
  logo: { textAlign: "center", fontSize: 34, fontWeight: "900", letterSpacing: 5, color: "#FFFFFF", marginBottom: 24 },
  title: { fontSize: 27, fontWeight: "800", color: "#FFFFFF", textAlign: "center" },
  subtitle: { marginTop: 8, marginBottom: 26, fontSize: 14, color: "#94A3B8", textAlign: "center" },
  googleButton: { minHeight: 54, borderRadius: 13, backgroundColor: "#24344F", borderWidth: 1, borderColor: "#49617F", alignItems: "center", justifyContent: "center" },
  googleText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  separator: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 22 },
  line: { flex: 1, height: 1, backgroundColor: "#293A54" },
  orText: { color: "#8290A8", fontSize: 12 },
  input: { height: 54, borderWidth: 1, borderColor: "#334155", borderRadius: 12, paddingHorizontal: 16, marginBottom: 14, backgroundColor: "#111D32", color: "#FFFFFF", fontSize: 15 },
  button: { height: 54, borderRadius: 12, backgroundColor: "#3478F6", alignItems: "center", justifyContent: "center", marginTop: 4 },
  disabled: { opacity: 0.6 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  linkButton: { alignItems: "center", marginTop: 18 },
  linkText: { color: "#8AB4FF", fontSize: 13, textAlign: "center" },
});
