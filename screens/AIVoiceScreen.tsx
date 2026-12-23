import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from "expo-audio";
import { useTranslation } from "react-i18next";

import { generateVoice } from "../services/voice";

const GEMINI_VOICES = [
  { name: "Achernar", descriptionKey: "soft" },
  { name: "Achird", descriptionKey: "friendly" },
  { name: "Algenib", descriptionKey: "roughTone" },
  { name: "Algieba", descriptionKey: "gentle" },
  { name: "Alnilam", descriptionKey: "firm" },
  { name: "Aoede", descriptionKey: "light" },
  { name: "Autonoe", descriptionKey: "bright" },
  { name: "Callirrhoe", descriptionKey: "calm" },
  { name: "Charon", descriptionKey: "informative" },
  { name: "Despina", descriptionKey: "gentle" },
  { name: "Enceladus", descriptionKey: "breathy" },
  { name: "Erinome", descriptionKey: "clear" },
  { name: "Fenrir", descriptionKey: "energetic" },
  { name: "Gacrux", descriptionKey: "mature" },
  { name: "Iapetus", descriptionKey: "precise" },
  { name: "Kore", descriptionKey: "firm" },
  { name: "Laomedeia", descriptionKey: "lively" },
  { name: "Leda", descriptionKey: "youthful" },
  { name: "Orus", descriptionKey: "firm" },
  { name: "Puck", descriptionKey: "upbeat" },
  { name: "Pulcherrima", descriptionKey: "expressive" },
  { name: "Rasalgethi", descriptionKey: "informative" },
  { name: "Sadachbia", descriptionKey: "vibrant" },
  { name: "Sadaltager", descriptionKey: "knowledgeable" },
  { name: "Schedar", descriptionKey: "steady" },
  { name: "Sulafat", descriptionKey: "warm" },
  { name: "Umbriel", descriptionKey: "calm" },
  { name: "Vindemiatrix", descriptionKey: "gentle" },
  { name: "Zephyr", descriptionKey: "bright" },
  { name: "Zubenelgenubi", descriptionKey: "natural" },
] as const;

export default function AIVoiceScreen() {
  const { t } = useTranslation();

  const [text, setText] = useState("");
  const [voiceName, setVoiceName] = useState<string>("Sulafat");
  const [voiceGender, setVoiceGender] = useState<"male" | "female" | "neutral">("neutral");
  const [voiceAge, setVoiceAge] = useState(35);
  const [audioUrl, setAudioUrl] =
    useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);

  const playerRef =
    useRef<AudioPlayer | null>(null);

  const statusSubscriptionRef = useRef<{
    remove: () => void;
  } | null>(null);

  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
    });

    return () => {
      statusSubscriptionRef.current?.remove();
      statusSubscriptionRef.current = null;

      playerRef.current?.remove();
      playerRef.current = null;
    };
  }, []);

  const unloadSound = () => {
    statusSubscriptionRef.current?.remove();
    statusSubscriptionRef.current = null;

    playerRef.current?.remove();
    playerRef.current = null;

    setPlaying(false);
  };

  const handlePlaybackStatus = (
    status: AudioStatus
  ) => {
    setPlaying(status.playing);

    if (status.didJustFinish) {
      setPlaying(false);
    }
  };

  const handleGenerate = async () => {
    const cleanText = text.trim();

    if (!cleanText) {
      Alert.alert(
        t("common.appName"),
        t("aiVoice.errors.emptyText")
      );
      return;
    }

    if (loading) {
      return;
    }

    setLoading(true);

    try {
      unloadSound();
      setAudioUrl(null);

      const result =
        await generateVoice(cleanText, { voiceName, voiceGender, voiceAge });

      if (!result.success) {
        Alert.alert(
          t("aiVoice.title"),
          result.error ??
            t("aiVoice.errors.generationFailed")
        );
        return;
      }

      const url = result.audioUrl?.trim();

      if (!url) {
        Alert.alert(
          t("common.appName"),
          t("aiVoice.errors.audioMissing")
        );
        return;
      }

      setAudioUrl(url);

      Alert.alert(
        t("common.appName"),
        t("aiVoice.success.generated")
      );
    } catch (error) {
      console.error(
        "AI Voice error:",
        error
      );

      Alert.alert(
        t("common.error"),
        error instanceof Error
          ? error.message
          : t("aiVoice.errors.unexpected")
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePlayPause = () => {
    if (!audioUrl || loading) {
      return;
    }

    try {
      if (!playerRef.current) {
        const player =
          createAudioPlayer(audioUrl);

        playerRef.current = player;

        statusSubscriptionRef.current =
          player.addListener(
            "playbackStatusUpdate",
            handlePlaybackStatus
          );

        player.play();
        return;
      }

      if (playerRef.current.playing) {
        playerRef.current.pause();
      } else {
        playerRef.current.play();
      }
    } catch (error) {
      console.error(
        "Audio playback error:",
        error
      );

      setPlaying(false);

      Alert.alert(
        t("common.error"),
        error instanceof Error
          ? error.message
          : t("aiVoice.errors.playbackFailed")
      );
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>
        🎤 {t("aiVoice.title")}
      </Text>

      <Text style={styles.subtitle}>
        {t("aiVoice.subtitle")}
      </Text>

      <Text style={styles.sectionTitle}>{t("voiceUi.chooseVoice", "Choose a voice · 30 Gemini voices")}</Text>
      <View style={styles.voiceGrid}>
        {GEMINI_VOICES.map((voice) => {
          const selected = voiceName === voice.name;
          return (
            <Pressable key={voice.name} disabled={loading} onPress={() => setVoiceName(voice.name)} style={[styles.voiceOption, selected && styles.voiceOptionSelected]}>
              <Text style={[styles.voiceName, selected && styles.voiceNameSelected]}>{voice.name}</Text>
              <Text style={styles.voiceDescription}>{t(`voiceUi.descriptions.${voice.descriptionKey}`, voice.descriptionKey)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionTitle}>{t("voiceUi.character", "Voice character")}</Text>
      <View style={styles.choiceRow}>
        {([{ value: "male", label: t("voiceUi.male", "Male") }, { value: "female", label: t("voiceUi.female", "Female") }, { value: "neutral", label: t("voiceUi.any", "Any") }] as const).map((option) => (
          <Pressable key={option.value} disabled={loading} onPress={() => setVoiceGender(option.value)} style={[styles.choice, voiceGender === option.value && styles.choiceSelected]}>
            <Text style={styles.choiceText}>{option.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>{t("voiceUi.age", "Approximate voice age")}: {voiceAge}</Text>
      <View style={styles.ageRow}>
        <Pressable disabled={loading || voiceAge <= 5} onPress={() => setVoiceAge((age) => Math.max(5, age - 5))} style={styles.ageButton}><Text style={styles.ageButtonText}>−</Text></Pressable>
        <Text style={styles.ageValue}>{voiceAge}</Text>
        <Pressable disabled={loading || voiceAge >= 90} onPress={() => setVoiceAge((age) => Math.min(90, age + 5))} style={styles.ageButton}><Text style={styles.ageButtonText}>+</Text></Pressable>
      </View>
      <Text style={styles.voiceDisclaimer}>{t("voiceUi.disclaimer", "Age and male/female character are style instructions sent to Gemini. Results also depend on the selected voice's natural tone; exact age or gender cannot be guaranteed.")}</Text>

      <TextInput
        style={styles.input}
        placeholder={t("aiVoice.textPlaceholder")}
        placeholderTextColor="#64748B"
        value={text}
        onChangeText={setText}
        multiline
        editable={!loading}
        textAlignVertical="top"
      />

      <Pressable
        style={[
          styles.generateButton,
          loading &&
            styles.buttonDisabled,
        ]}
        onPress={() => {
          void handleGenerate();
        }}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator
            color="#FFFFFF"
          />
        ) : (
          <Text style={styles.buttonText}>
            {t("aiVoice.generateButton")}
          </Text>
        )}
      </Pressable>

      {audioUrl && (
        <View style={styles.resultCard}>
          <Text style={styles.resultTitle}>
            🔊 {t("aiVoice.result.title")}
          </Text>

          <Text style={styles.resultText}>
            {t("aiVoice.result.description")}
          </Text>

          <Pressable
            style={styles.playButton}
            onPress={handlePlayPause}
          >
            <Text
              style={styles.playButtonText}
            >
              {playing
                ? `⏸ ${t("aiVoice.player.pause")}`
                : `▶️ ${t("aiVoice.player.play")}`}
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0F172A",
  },

  title: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
    textAlign: "center",
  },

  subtitle: {
    color: "#94A3B8",
    fontSize: 16,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 24,
  },

  contentContainer: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 48 },
  sectionTitle: { color: "#E2E8F0", fontSize: 16, fontWeight: "800", marginTop: 22, marginBottom: 10 },
  voiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  voiceOption: { minWidth: "30%", flexGrow: 1, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: "#334155", backgroundColor: "#1E293B" },
  voiceOptionSelected: { borderColor: "#60A5FA", backgroundColor: "#1D3B65" },
  voiceName: { color: "#CBD5E1", fontSize: 13, fontWeight: "800" },
  voiceNameSelected: { color: "#FFFFFF" },
  voiceDescription: { color: "#94A3B8", fontSize: 11, marginTop: 3 },
  choiceRow: { flexDirection: "row", gap: 8 },
  choice: { flex: 1, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#334155", alignItems: "center" },
  choiceSelected: { borderColor: "#60A5FA", backgroundColor: "#1D3B65" },
  choiceText: { color: "#E2E8F0", fontWeight: "700" },
  ageRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28 },
  ageButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#334155", alignItems: "center", justifyContent: "center" },
  ageButtonText: { color: "#FFFFFF", fontSize: 24, fontWeight: "700" },
  ageValue: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  voiceDisclaimer: { color: "#94A3B8", fontSize: 12, lineHeight: 18, marginTop: 8, marginBottom: 8 },
  input: {
    minHeight: 150,
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 14,
    color: "#FFFFFF",
    padding: 15,
    fontSize: 16,
  },

  generateButton: {
    height: 52,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },

  resultCard: {
    marginTop: 24,
    padding: 18,
    borderRadius: 14,
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "#334155",
  },

  resultTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
  },

  resultText: {
    color: "#94A3B8",
    fontSize: 14,
    marginTop: 8,
  },

  playButton: {
    height: 50,
    marginTop: 18,
    borderRadius: 12,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },

  playButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});