import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { LANGUAGES, setLanguage, type SupportedLanguageCode } from "../i18n";
import { supabase } from "../services/supabase";
import { useTranslation } from "react-i18next";

export default function ChooseLanguageScreen() {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<SupportedLanguageCode | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const filtered = useMemo(() => LANGUAGES.filter((item) =>
    (item.name + " " + item.nativeName).toLowerCase().includes(search.toLowerCase())
  ), [search]);

  const save = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setError("");
    try {
      // Apply and persist locally first. A temporary auth/network failure must
      // never prevent the user from using the language they just selected.
      const applied = await setLanguage(selected);
      if (!applied) throw new Error(t("languageUi.saveFailed", "Could not save language settings."));

      try {
        const { error: updateError } = await supabase.auth.updateUser({
          data: { preferred_language: selected },
        });
        if (updateError) console.warn("CREOVA: language saved locally; profile sync failed:", updateError.message);
      } catch (syncError) {
        console.warn("CREOVA: language saved locally; profile sync unavailable:", syncError);
      }
      router.replace("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("languageUi.saveFailed", "Could not save language."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>CREOVA</Text>
      <Text style={styles.title}>{t("languageUi.title", "Choose app language")}</Text>
      <Text style={styles.subtitle}>{t("languageUi.subtitle", "Choose one of 48 languages to continue.")}</Text>
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder={t("languageUi.search", "Search languages...")}
        placeholderTextColor="#8290A8"
      />
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.code}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable style={[styles.option, selected === item.code && styles.optionSelected]} onPress={() => setSelected(item.code as SupportedLanguageCode)}>
            <View style={styles.optionText}>
              <Text style={styles.native}>{item.nativeName}</Text>
              <Text style={styles.english}>{item.name}</Text>
            </View>
            <Text style={styles.check}>{selected === item.code ? "✓" : ""}</Text>
          </Pressable>
        )}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={[styles.button, (!selected || saving) && styles.disabled]} onPress={save} disabled={!selected || saving}>
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{t("home.continueJourney", "Continue your journey")}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#080F20", paddingHorizontal: 22, paddingTop: 56, paddingBottom: 24 },
  brand: { color: "#8AB4FF", textAlign: "center", fontSize: 16, fontWeight: "900", letterSpacing: 5, marginBottom: 18 },
  title: { color: "#FFFFFF", fontSize: 25, fontWeight: "800", textAlign: "center" },
  subtitle: { color: "#9BAAC4", fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 8, marginBottom: 18 },
  search: { minHeight: 50, borderWidth: 1, borderColor: "#334155", borderRadius: 12, paddingHorizontal: 14, color: "#FFFFFF", backgroundColor: "#111D32", marginBottom: 10 },
  option: { minHeight: 58, borderBottomWidth: 1, borderBottomColor: "#263854", flexDirection: "row", alignItems: "center", paddingHorizontal: 10 },
  optionSelected: { backgroundColor: "#172B52", borderRadius: 10 },
  optionText: { flex: 1 },
  native: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  english: { color: "#8290A8", fontSize: 11, marginTop: 2 },
  check: { color: "#72D6A0", fontSize: 19, fontWeight: "900" },
  button: { minHeight: 54, backgroundColor: "#3478F6", borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 14 },
  disabled: { opacity: 0.5 },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  error: { color: "#FDA4AF", textAlign: "center", fontSize: 12, marginTop: 8 },
});
