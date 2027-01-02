import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTheme } from "../hooks/useTheme";
import { supabase } from "../services/supabase";

type YoutubeConnection = {
  channelId: string | null;
  channelTitle: string | null;
  connectedAt: string | null;
};

export default function IntegrationsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ youtube?: string; reason?: string }>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [connection, setConnection] = useState<YoutubeConnection | null>(null);

  const fetchStatus = useCallback(async (): Promise<YoutubeConnection | null> => {
    const { data, error } = await supabase.functions.invoke("youtube-connection-status", { body: {} });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error ?? "YouTube ulanish holatini olib bo‘lmadi.");
    return data.connected ? data.connection : null;
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      setConnection(await fetchStatus());
    } catch (error) {
      Alert.alert("CREOVA", error instanceof Error ? error.message : "Integratsiyalarni tekshirishda xatolik.");
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const status = await fetchStatus();
        if (active) setConnection(status);
      } catch (error) {
        if (active) Alert.alert("CREOVA", error instanceof Error ? error.message : "Integratsiyalarni tekshirishda xatolik.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void refresh();
    return () => { active = false; };
  }, [fetchStatus]);

  useEffect(() => {
    if (params.youtube === "connected") {
      Alert.alert("YouTube", "Hisob CREOVA’ga ulandi.");
      let active = true;
      const refresh = async () => {
        try {
          const status = await fetchStatus();
          if (active) setConnection(status);
        } catch (error) {
          if (active) Alert.alert("CREOVA", error instanceof Error ? error.message : "YouTube ulanish holatini yangilab bo‘lmadi.");
        }
      };
      void refresh();
      return () => { active = false; };
    }
    if (params.youtube === "error") {
      Alert.alert("YouTube", "Ulanish yakunlanmadi. Google OAuth sozlamalarini tekshiring.");
    }
  }, [fetchStatus, params.youtube, params.reason]);

  const connectYoutube = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("youtube-oauth-start", { body: {} });
      if (error) throw error;
      if (!data?.success || typeof data.authorizationUrl !== "string") {
        throw new Error(data?.error ?? "YouTube OAuth hali sozlanmagan.");
      }
      await Linking.openURL(data.authorizationUrl);
    } catch (error) {
      Alert.alert("YouTube", error instanceof Error ? error.message : "Ulanishni boshlash imkoni bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const disconnectYoutube = () => {
    Alert.alert(
      "YouTube ulanishini uzish",
      "CREOVA saqlagan YouTube tokenini bekor qilasizmi?",
      [
        { text: t("common.cancel", "Bekor qilish"), style: "cancel" },
        {
          text: "Ulanishni uzish",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                const { data, error } = await supabase.functions.invoke("youtube-disconnect", { body: {} });
                if (error) throw error;
                if (!data?.success) throw new Error(data?.error ?? "Ulanishni uzib bo‘lmadi.");
                setConnection(null);
              } catch (error) {
                Alert.alert("YouTube", error instanceof Error ? error.message : "Ulanishni uzib bo‘lmadi.");
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    );
  };

  const cardStyle = [styles.card, { backgroundColor: colors.card, borderColor: colors.border }];
  const titleStyle = [styles.title, { color: colors.text }];
  const bodyStyle = [styles.description, { color: colors.mutedText }];

  return (
    <ScrollView style={{ flex:  1, backgroundColor: colors.background }} contentContainerStyle={styles.container}>
      <Text style={titleStyle}>{t("plugins.title", "Pluginlar va integratsiyalar")}</Text>
      <Text style={bodyStyle}>
        {t("plugins.subtitle", "Tashqi xizmatlarni CREOVA’ga xavfsiz ulang. Har bir ulanish sizning roziligingiz bilan amalga oshadi.")}
      </Text>

      <View style={cardStyle}>
        <View style={styles.cardHeader}>
          <Text style={[styles.serviceTitle, { color: colors.text }]}>▶ YouTube</Text>
          <View style={[styles.status, { backgroundColor: connection ? "#DCFCE7" : colors.background }]}>
            <Text style={{ color: connection ? "#166534" : colors.mutedText, fontSize: 12, fontWeight: "700" }}>
              {loading ? t("common.loading", "Tekshirilmoqda…") : connection ? t("plugins.connected", "Ulangan") : t("plugins.notConnected", "Ulanmagan")}
            </Text>
          </View>
        </View>
        <Text style={bodyStyle}>
          {connection?.channelTitle
            ? `Kanal: ${connection.channelTitle}`
            : t("plugins.youtubeDescription", "Kontent Studio orqali o‘zingiz tasdiqlagan videolarni YouTube kanaliga yuklash.")}
        </Text>
        {connection?.connectedAt ? (
          <Text style={bodyStyle}>Ulangan sana: {new Date(connection.connectedAt).toLocaleDateString()}</Text>
        ) : null}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            disabled={loading || busy}
            onPress={() => { void (connection ? Promise.resolve(disconnectYoutube()) : connectYoutube()); }}
            style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: loading || busy ? 0.6 : 1 }]}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : (
              <Text style={styles.primaryButtonText}>{connection ? t("plugins.disconnect", "Ulanishni uzish") : t("plugins.connect", "YouTube’ni ulash")}</Text>
            )}
          </Pressable>
          <Pressable accessibilityRole="button" disabled={loading || busy} onPress={() => { setLoading(true); void loadStatus(); }} style={[styles.secondaryButton, { borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: "600" }}>{t("plugins.refresh", "Yangilash")}</Text>
          </Pressable>
        </View>
        <Text style={[bodyStyle, styles.note]}>
          {t("plugins.youtubeSecurity", "Ruxsat faqat Google oynasida siz tasdiqlaganingizdan keyin beriladi. Token CREOVA serverida shifrlangan holda saqlanadi.")}
        </Text>
      </View>

      {[
        { name: "Google Drive", description: "Fayllarni saqlash va chatga Drive’dan import qilish." },
        { name: "Canva", description: "CREOVA g‘oyalari va kontentini Canva dizaynlariga aylantirish." },
        { name: "Dropbox", description: "Fayllarni bulutda saqlash va chatga import qilish." },
        { name: "Microsoft OneDrive", description: "Microsoft hisobidagi fayllarga xavfsiz kirish." },
        { name: "Notion", description: "Sahifalar, qaydlar va ish maydonlarini CREOVA bilan bog‘lash." },
        { name: "Slack", description: "Ish maydonidagi xabarlar va fayllar bilan ishlash." },
        { name: "Discord", description: "Server va bot integratsiyalarini ulash." },
        { name: "Telegram", description: "Bot orqali xabar va fayl almashish." },
        { name: "GitHub", description: "Repository, issue va pull requestlar bilan ishlash." },
        { name: "Supabase", description: "PostgreSQL, Auth, Storage, Edge Functions va Realtime loyihalarini boshqarish." },
        { name: "Replit", description: "Kod yozish, ilovalarni ishga tushirish va hamkorlikda ishlab chiqish." },
        { name: "Render", description: "Web servislar, workerlar, cron vazifalari va ma’lumotlar bazalarini deploy qilish." },
        { name: "Vercel", description: "Frontend va serverless ilovalarni deploy qilish." },
        { name: "Netlify", description: "Web ilovalar, build va serverless funksiyalarni joylashtirish." },
        { name: "Firebase", description: "Auth, Firestore, Storage va serverless backend xizmatlari." },
        { name: "Railway", description: "Ilovalar, workerlar va ma’lumotlar bazalarini joylashtirish." },
        { name: "OpenAI", description: "Qo‘shimcha AI model provayderi." },
        { name: "Anthropic Claude", description: "Claude AI model provayderi." },
        { name: "Google Gemini", description: "CREOVA chatining mavjud AI provayderi." },
      ].map((service) => (
        <View key={service.name} style={cardStyle}>
          <View style={styles.cardHeader}>
            <Text style={[styles.serviceTitle, { color: colors.text }]}>{service.name}</Text>
            <View style={[styles.status, { backgroundColor: colors.background }]}>
              <Text style={{ color: colors.mutedText, fontSize: 12, fontWeight: "700" }}>
                {t("plugins.requiresSetup", "Sozlash talab qilinadi")}
              </Text>
            </View>
          </View>
          <Text style={bodyStyle}>{service.description}</Text>
          <Text style={[bodyStyle, styles.note]}>
            {t("plugins.integrationUnavailable", "Bu xizmat uchun OAuth/API kalitlari va server integratsiyasi hali yoqilmagan.")}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingTop: 58, paddingBottom: 40, gap: 14 },
  title: { fontSize: 27, fontWeight: "800" },
  description: { fontSize: 14, lineHeight: 21, marginTop: 8 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 8 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  serviceTitle: { fontSize: 18, fontWeight: "800" },
  status: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  primaryButton: { minHeight: 44, borderRadius: 10, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", flex: 1 },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "700" },
  secondaryButton: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  note: { marginTop: 4, fontSize: 12 },
  comingSoon: { fontSize: 12, fontWeight: "600", marginTop: 6 },
});
