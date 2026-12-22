import { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { router } from "expo-router";
import { getCurrentUser, startPhoneVerification, verifyPhoneCode } from "../services/auth";
import { getLanguageForPhone } from "../i18n/phoneLanguage";

export default function VerifyPhoneScreen() {
  const [phone, setPhone] = useState("+998");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getCurrentUser().then((user) => {
      if (!active || !user) return;
      const savedPhone = typeof user.user_metadata?.phone === "string"
        ? user.user_metadata.phone
        : user.phone || "+998";
      setPhone(savedPhone);
      if (user.phone && user.phone_confirmed_at) {
        router.replace("/dashboard");
      }
    });
    return () => { active = false; };
  }, []);

  const sendCode = async () => {
    if (sending || verifying) return;
    setSending(true);
    setError("");
    setMessage("");
    try {
      const result = await startPhoneVerification(phone);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setSent(true);
      setCode("");
      setMessage("6 xonali tasdiqlash kodi telefoningizga yuborildi. Kod 60 soniya ichida amal qiladi.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "SMS yuborilmadi. Qayta urinib ko‘ring.");
    } finally {
      setSending(false);
    }
  };

  const confirmCode = async () => {
    if (verifying || code.length !== 6) return;
    setVerifying(true);
    setError("");
    try {
      const result = await verifyPhoneCode(phone, code);
      if (!result.success) {
        setError(result.message);
        return;
      }
      router.replace("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kod tasdiqlanmadi.");
    } finally {
      setVerifying(false);
    }
  };

  const busy = sending || verifying;
  const suggested = getLanguageForPhone(phone);

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <Text style={styles.brand}>CREOVA</Text>
          <View style={styles.icon}><Text style={styles.iconText}>✉</Text></View>
          <Text style={styles.title}>Telefon raqamini tasdiqlang</Text>
          <Text style={styles.subtitle}>Hisobingizni himoyalash uchun telefoningizga yuborilgan 6 xonali SMS-kodni kiriting.</Text>

          <Text style={styles.label}>Telefon raqami</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={(value) => { setPhone(value); setSent(false); setCode(""); setError(""); setMessage(""); }}
            placeholder="+998 90 123 45 67"
            placeholderTextColor="#8290A8"
            keyboardType="phone-pad"
            editable={!busy}
            autoCapitalize="none"
          />
          {suggested ? <Text style={styles.hint}>Davlat kodi bo‘yicha tavsiya etilgan til: {suggested.toUpperCase()}.</Text> : null}

          <Pressable style={[styles.secondaryButton, busy && styles.disabled]} onPress={sendCode} disabled={busy}>
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{sent ? "Kodni qayta yuborish" : "SMS kodini yuborish"}</Text>}
          </Pressable>

          {sent ? (
            <>
              <Text style={styles.label}>6 xonali SMS-kod</Text>
              <TextInput
                style={[styles.input, styles.codeInput]}
                value={code}
                onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                placeholderTextColor="#8290A8"
                keyboardType="number-pad"
                maxLength={6}
                editable={!busy}
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                accessibilityLabel="6 xonali SMS kodi"
              />
              <Pressable style={[styles.primaryButton, (busy || code.length !== 6) && styles.disabled]} onPress={confirmCode} disabled={busy || code.length !== 6}>
                {verifying ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Tasdiqlash</Text>}
              </Pressable>
            </>
          ) : null}

          {message ? <Text style={styles.success}>{message}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={() => Alert.alert("Telefon tasdiqlash", "CREOVA hisobingizga kirish uchun telefon raqamini tasdiqlash talab qilinadi.")} style={styles.help}>
            <Text style={styles.helpText}>Nega bu kerak?</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#080F20" },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24 },
  content: { width: "100%", maxWidth: 460, alignSelf: "center" },
  brand: { color: "#FFFFFF", fontSize: 19, fontWeight: "900", letterSpacing: 5, textAlign: "center", marginBottom: 34 },
  icon: { width: 72, height: 72, borderRadius: 24, alignSelf: "center", alignItems: "center", justifyContent: "center", backgroundColor: "#172B52", borderWidth: 1, borderColor: "#315B9C" },
  iconText: { color: "#8AB4FF", fontSize: 32 },
  title: { color: "#FFFFFF", fontSize: 24, fontWeight: "800", textAlign: "center", marginTop: 24 },
  subtitle: { color: "#9BAAC4", fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 10, marginBottom: 24 },
  label: { color: "#D8E2F4", fontSize: 13, fontWeight: "700", marginBottom: 8, marginTop: 14 },
  input: { minHeight: 54, borderWidth: 1, borderColor: "#334155", borderRadius: 13, paddingHorizontal: 15, backgroundColor: "#111D32", color: "#FFFFFF", fontSize: 16 },
  codeInput: { fontSize: 26, fontWeight: "800", letterSpacing: 9, textAlign: "center" },
  hint: { color: "#8290A8", fontSize: 11, marginTop: 7 },
  secondaryButton: { minHeight: 52, borderRadius: 13, backgroundColor: "#24344F", borderWidth: 1, borderColor: "#49617F", alignItems: "center", justifyContent: "center", marginTop: 18 },
  primaryButton: { minHeight: 54, borderRadius: 13, backgroundColor: "#3478F6", alignItems: "center", justifyContent: "center", marginTop: 16 },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  success: { color: "#72D6A0", fontSize: 12, lineHeight: 18, marginTop: 16, textAlign: "center" },
  error: { color: "#FDA4AF", fontSize: 12, lineHeight: 18, marginTop: 16, textAlign: "center" },
  help: { alignItems: "center", marginTop: 24 },
  helpText: { color: "#8AB4FF", fontSize: 13, fontWeight: "700" },
});
