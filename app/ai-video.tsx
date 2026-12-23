import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  VideoView,
  useVideoPlayer,
} from "expo-video";

import { getVideoCost } from "../services/featureCosts";
import { useTranslation } from "react-i18next";
import { VIDEO_SUBTITLE_LANGUAGES, parseSrtSubtitles, type SubtitlePosition, type VideoSubtitleLanguage } from "../services/videoStudio/subtitles";
import { createGenerationId } from "../services/generation";

import {
  generateVideo,
  getVideoStatus,
  type VideoAspectRatio,
} from "../services/video";

const POLL_INTERVAL_MS = 5000;
const MAX_POLL_ATTEMPTS = 720;
const DURATIONS = [
  { seconds: 3, label: "3 soniya" },
  { seconds: 6, label: "6 soniya" },
  { seconds: 10, label: "10 soniya" },
  { seconds: 15, label: "15 soniya" },
  { seconds: 60, label: "1 daqiqa" },
  { seconds: 120, label: "2 daqiqa" },
  { seconds: 180, label: "3 daqiqa" },
  { seconds: 300, label: "5 daqiqa" },
  { seconds: 600, label: "10 daqiqa" },
  { seconds: 900, label: "15 daqiqa" },
] as const;
const ASPECT_RATIOS: {
  label: string;
  value: VideoAspectRatio;
}[] = [
  { label: "16:9 · Gorizontal", value: "16:9" },
  { label: "9:16 · Vertikal", value: "9:16" },
  { label: "1:1 · Kvadrat", value: "1:1" },
];

function normalizeProgress(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, value));
}

function readableStatus(status: string) {
  if (status === "queued") return "Navbatda";
  if (status === "processing") return "Yaratilmoqda";
  if (status === "completed") return "Tayyor";
  if (status === "failed") return "Xatolik";
  if (status === "cancelled") return "Bekor qilindi";
  return status;
}

export default function AIVideoScreen() {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState("");
  const [durationSeconds, setDurationSeconds] = useState<number>(60);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>("9:16");
  const [videoId, setVideoId] = useState<string | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("idle");
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pendingGenerationId, setPendingGenerationId] = useState<string | null>(null);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [subtitleLanguage, setSubtitleLanguage] = useState<VideoSubtitleLanguage>("uz");
  const [subtitlePosition, setSubtitlePosition] = useState<SubtitlePosition>("bottom");
  const [subtitleFontSize, setSubtitleFontSize] = useState(42);
  const [subtitleTextColor, setSubtitleTextColor] = useState("#FFFFFF");
  const [subtitleBackgroundOpacity, setSubtitleBackgroundOpacity] = useState(0.55);
  const [subtitleSrt, setSubtitleSrt] = useState("");

  const mountedRef = useRef(true);
  const pollingTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollCountRef = useRef(0);
  const checkingRef = useRef(false);
  const checkVideoStatusRef =
    useRef<((generationId: string, videoId: string) => Promise<boolean>) | null>(
      null,
    );

  const player = useVideoPlayer(videoUrl, (videoPlayer) => {
    videoPlayer.loop = false;
  });

  const clearPollingTimer = useCallback(() => {
    if (pollingTimerRef.current) {
      clearTimeout(pollingTimerRef.current);
      pollingTimerRef.current = null;
    }
  }, []);

  const stopPolling = useCallback(() => {
    clearPollingTimer();
    checkingRef.current = false;
  }, [clearPollingTimer]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearPollingTimer();
      checkVideoStatusRef.current = null;
    };
  }, [clearPollingTimer]);

  const scheduleNextCheck = useCallback(
    (currentGenerationId: string, currentVideoId: string) => {
      clearPollingTimer();

      if (!mountedRef.current) return;

      pollingTimerRef.current = setTimeout(() => {
        pollingTimerRef.current = null;
        void checkVideoStatusRef.current?.(
          currentGenerationId,
          currentVideoId,
        );
      }, POLL_INTERVAL_MS);
    },
    [clearPollingTimer],
  );

  const checkVideoStatus = useCallback(
    async (
      currentGenerationId: string,
      currentVideoId: string,
    ): Promise<boolean> => {
      if (!mountedRef.current || checkingRef.current) return false;

      checkingRef.current = true;

      try {
        const result = await getVideoStatus(
          currentGenerationId,
          currentVideoId,
        );

        if (!mountedRef.current) return true;

        if (!result.success) {
          stopPolling();
          setLoading(false);
          // A status request can fail because of a temporary network issue.
          // Keep the last known state so the user can retry without generating
          // another job or charging coins again.

          Alert.alert(
            "Video xatosi",
            result.error ?? "Video holatini tekshirib bo‘lmadi.",
          );
          return true;
        }

        const nextStatus = result.status ?? "processing";
        setStatus(nextStatus);
        setProgress(normalizeProgress(result.progress));

        if (result.videoUrl) {
          setVideoUrl(result.videoUrl);
        }

        if (nextStatus === "completed") {
          stopPolling();
          setLoading(false);
          setPendingGenerationId(null);

          if (result.videoUrl) {
            Alert.alert("CREOVA", t("aiVideo.videoReadyMessage", "Your video is ready."));
          } else {
            Alert.alert(
              "CREOVA",
              "Video tayyor, lekin MP4 manzili qaytmadi.",
            );
          }
          return true;
        }

        if (nextStatus === "failed" || nextStatus === "cancelled") {
          stopPolling();
          setLoading(false);
          setPendingGenerationId(null);
          Alert.alert(
            "Video yaratilmadi",
            result.error ?? "Video yaratish muvaffaqiyatsiz tugadi.",
          );
          return true;
        }

        pollCountRef.current += 1;

        if (pollCountRef.current >= MAX_POLL_ATTEMPTS) {
          stopPolling();
          setLoading(false);
          Alert.alert(
            "Tekshiruv to‘xtatildi",
            "Video hali tayyor emas. Keyinroq qayta tekshiring.",
          );
          return true;
        }

        scheduleNextCheck(currentGenerationId, currentVideoId);
        return false;
      } catch (error) {
        if (!mountedRef.current) return true;

        stopPolling();
        setLoading(false);
        Alert.alert(
          "Video xatosi",
          error instanceof Error
            ? error.message
            : "Video holatini tekshirishda xatolik yuz berdi.",
        );
        return true;
      } finally {
        checkingRef.current = false;
      }
    },
    [scheduleNextCheck, stopPolling],
  );

  useEffect(() => {
    checkVideoStatusRef.current = checkVideoStatus;

    return () => {
      checkVideoStatusRef.current = null;
    };
  }, [checkVideoStatus]);

  const handleGenerate = async () => {
    const cleanPrompt = prompt.trim();
    let subtitleSettings:
      | {
          enabled: true;
          language: VideoSubtitleLanguage;
          cues: ReturnType<typeof parseSrtSubtitles>;
          style: {
            position: SubtitlePosition;
            fontSize: number;
            textColor: string;
            backgroundColor: string;
            backgroundOpacity: number;
          };
        }
      | undefined;

    if (subtitlesEnabled) {
      if (durationSeconds <= 15) {
        Alert.alert("Subtitrlar", "Subtitrli eksport uchun 1 daqiqa yoki undan uzun Video Studio formatini tanlang.");
        return;
      }
      try {
        const cues = parseSrtSubtitles(subtitleSrt, durationSeconds * 1000);
        subtitleSettings = {
          enabled: true,
          language: subtitleLanguage,
          cues,
          style: {
            position: subtitlePosition,
            fontSize: subtitleFontSize,
            textColor: subtitleTextColor,
            backgroundColor: "#000000",
            backgroundOpacity: subtitleBackgroundOpacity,
          },
        };
      } catch (error) {
        Alert.alert(
          "Subtitr fayli noto‘g‘ri",
          error instanceof Error ? error.message : "SRT subtitrlarini tekshirib bo‘lmadi.",
        );
        return;
      }
    }

    if (!cleanPrompt) {
      Alert.alert("CREOVA", "Video uchun prompt kiriting.");
      return;
    }

    if (loading) return;

    stopPolling();
    pollCountRef.current = 0;

    setLoading(true);
    setVideoId(null);
    setGenerationId(null);
    setVideoUrl(null);
    setStatus("queued");
    setProgress(0);

    try {
      const requestGenerationId = pendingGenerationId ?? createGenerationId();
      if (!pendingGenerationId) setPendingGenerationId(requestGenerationId);

      const result = await generateVideo(cleanPrompt, {
        durationSeconds,
        aspectRatio,
        generationId: requestGenerationId,
        subtitleSettings,
      });

      if (!mountedRef.current) return;

      if (!result.success || !result.generationId || !result.videoId) {
        setLoading(false);
        setStatus("failed");
        Alert.alert(
          "Video yaratilmadi",
          result.error ?? "Video generation failed.",
        );
        return;
      }

      setGenerationId(result.generationId);
      setVideoId(result.videoId);
      setStatus(result.status ?? "processing");
      setProgress(normalizeProgress(result.progress));

      const finished = await checkVideoStatus(
        result.generationId,
        result.videoId,
      );

      if (!finished && mountedRef.current) {
        scheduleNextCheck(result.generationId, result.videoId);
      }
    } catch (error) {
      if (!mountedRef.current) return;

      stopPolling();
      setLoading(false);
      setStatus("failed");
      Alert.alert(
        "Xatolik",
        error instanceof Error
          ? error.message
          : "Video yaratishda kutilmagan xatolik yuz berdi.",
      );
    }
  };

  const handleRetryStatus = async () => {
    if (!generationId || !videoId || loading) return;
    setLoading(true);
    const finished = await checkVideoStatus(generationId, videoId);
    if (!finished && mountedRef.current) {
      scheduleNextCheck(generationId, videoId);
    }
  };

  const handleReset = () => {
    stopPolling();
    setPrompt("");
    setPendingGenerationId(null);
    setVideoId(null);
    setGenerationId(null);
    setVideoUrl(null);
    setStatus("idle");
    setProgress(0);
    setLoading(false);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.eyebrow}>{t("aiVideo.studio", "CREOVA STUDIO")}</Text>
      <Text style={styles.title}>{t("aiVideo.title", "AI Video")}</Text>
      <Text style={styles.subtitle}>
        Matnli tavsifdan AI video yarating
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("videoStudioUi.promptTitle", "1. Video description")}</Text>
        <TextInput
          style={styles.input}
          placeholder={t("aiVideo.promptPlaceholder", "Describe the video you want to create...")}
          placeholderTextColor="#8290A5"
          value={prompt}
          onChangeText={(value) => {
            setPrompt(value);
            setPendingGenerationId(null);
          }}
          multiline
          editable={!loading}
          textAlignVertical="top"
          maxLength={9000}
        />
        <Text style={styles.helper}>
          {prompt.length}/9000 belgi
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("videoStudioUi.durationTitle", "2. Video duration")}</Text>
        <View style={styles.optionRow}>
          {DURATIONS.map(({ seconds, label }) => {
            const selected = durationSeconds === seconds;

            return (
              <Pressable
                key={seconds}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: loading || seconds > 15 }}
                disabled={loading || seconds > 15}
                onPress={() => {
                  setDurationSeconds(seconds);
                  setPendingGenerationId(null);
                }}
                style={[
                  styles.durationOption,
                  selected && styles.optionSelected,
                  loading && styles.optionDisabled,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    selected && styles.optionTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.helper}>
          3–15 soniyalik qisqa videolar mavjud. 15 soniyadan uzun Video Studio videolari yangi AI provayderi ulanmaguncha vaqtincha o‘chiq.
        </Text>
        <Text style={styles.helper}>
          {durationSeconds > 15 ? "15 soniyadan uzun videolar yangi AI provayderi ulanmaguncha vaqtincha mavjud emas." : `Narxi: ${getVideoCost(durationSeconds)} coin.`}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("videoStudioUi.ratioTitle", "3. Aspect ratio")}</Text>
        {ASPECT_RATIOS.map((ratio) => {
          const selected = aspectRatio === ratio.value;

          return (
            <Pressable
              key={ratio.value}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: loading }}
              disabled={loading}
              onPress={() => {
                setAspectRatio(ratio.value);
                setPendingGenerationId(null);
              }}
              style={[
                styles.ratioOption,
                selected && styles.optionSelected,
                loading && styles.optionDisabled,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  selected && styles.optionTextSelected,
                ]}
              >
                {ratio.label}
              </Text>
              <Text style={styles.ratioValue}>{ratio.value}</Text>
            </Pressable>
          );
        })}
        {aspectRatio === "1:1" && (
          <Text style={styles.helper}>
            Kvadrat format tanlovi yakuniy MP4 montajida saqlanadi.
          </Text>
        )}
      </View>


      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("videoStudioUi.subtitlesTitle", "4. Subtitles (48 languages)")}</Text>
        <Text style={styles.helper}>
          SRT formatidagi vaqt belgili subtitr matnini kiriting. Subtitrlar MP4 fayliga kuydiriladi; 1 daqiqadan 15 daqiqagacha ishlaydi.
        </Text>
        {durationSeconds <= 15 ? (
          <Text style={styles.helper}>
            Subtitrli eksportni sozlash uchun 1 daqiqa yoki undan uzun davomiylikni tanlang.
          </Text>
        ) : (
          <>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: subtitlesEnabled, disabled: loading }}
              disabled={loading}
              onPress={() => {
                setSubtitlesEnabled((value) => !value);
                setPendingGenerationId(null);
              }}
              style={[styles.subtitleToggle, subtitlesEnabled && styles.optionSelected]}
            >
              <Text style={styles.optionText}>
                {subtitlesEnabled ? "✓ Subtitrlarni MP4 ga joylash" : "Subtitrlarni yoqish"}
              </Text>
            </Pressable>
            {subtitlesEnabled && (
              <>
                <Text style={styles.subtitleLabel}>{t("videoStudioUi.subtitleLanguage", "Subtitle language")}</Text>
                <View style={styles.languageGrid}>
                  {VIDEO_SUBTITLE_LANGUAGES.map((language) => {
                    const selected = subtitleLanguage === language.code;
                    return (
                      <Pressable
                        key={language.code}
                        accessibilityRole="button"
                        accessibilityState={{ selected, disabled: loading }}
                        disabled={loading}
                        onPress={() => {
                          setSubtitleLanguage(language.code);
                          setPendingGenerationId(null);
                        }}
                        style={[styles.languageOption, selected && styles.optionSelected]}
                      >
                        <Text style={[styles.languageText, selected && styles.optionTextSelected]}>
                          {language.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.subtitleLabel}>{t("videoStudioUi.subtitlePosition", "Subtitle position")}</Text>
                <View style={styles.optionRow}>
                  {([
                    ["bottom", "Pastda"],
                    ["top", "Yuqorida"],
                    ["center", "Markazda"],
                  ] as const).map(([position, label]) => (
                    <Pressable
                      key={position}
                      accessibilityRole="button"
                      accessibilityState={{ selected: subtitlePosition === position }}
                      disabled={loading}
                      onPress={() => {
                        setSubtitlePosition(position);
                        setPendingGenerationId(null);
                      }}
                      style={[styles.durationOption, subtitlePosition === position && styles.optionSelected]}
                    >
                      <Text style={[styles.optionText, subtitlePosition === position && styles.optionTextSelected]}>
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.subtitleLabel}>{t("videoStudioUi.fontSize", "Font size")}: {subtitleFontSize}</Text>
                <View style={styles.optionRow}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={loading || subtitleFontSize <= 24}
                    onPress={() => {
                      setSubtitleFontSize((size) => Math.max(24, size - 2));
                      setPendingGenerationId(null);
                    }}
                    style={styles.durationOption}
                  >
                    <Text style={styles.optionText}>A−</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={loading || subtitleFontSize >= 72}
                    onPress={() => {
                      setSubtitleFontSize((size) => Math.min(72, size + 2));
                      setPendingGenerationId(null);
                    }}
                    style={styles.durationOption}
                  >
                    <Text style={styles.optionText}>A+</Text>
                  </Pressable>
                </View>
                <Text style={styles.subtitleLabel}>{t("videoStudioUi.textColor", "Text color")}</Text>
                <View style={styles.optionRow}>
                  {([
                    ["#FFFFFF", "Oq"],
                    ["#FFFF00", "Sariq"],
                  ] as const).map(([color, label]) => (
                    <Pressable
                      key={color}
                      accessibilityRole="button"
                      accessibilityState={{ selected: subtitleTextColor === color }}
                      disabled={loading}
                      onPress={() => {
                        setSubtitleTextColor(color);
                        setPendingGenerationId(null);
                      }}
                      style={[styles.durationOption, subtitleTextColor === color && styles.optionSelected]}
                    >
                      <Text style={[styles.optionText, subtitleTextColor === color && styles.optionTextSelected]}>
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.subtitleLabel}>Orqa fon shaffofligi: {Math.round(subtitleBackgroundOpacity * 100)}%</Text>
                <View style={styles.optionRow}>
                  {([
                    [0.35, "Yengil"],
                    [0.55, "O‘rtacha"],
                    [0.75, "To‘q"],
                  ] as const).map(([opacity, label]) => (
                    <Pressable
                      key={opacity}
                      accessibilityRole="button"
                      accessibilityState={{ selected: subtitleBackgroundOpacity === opacity }}
                      disabled={loading}
                      onPress={() => {
                        setSubtitleBackgroundOpacity(opacity);
                        setPendingGenerationId(null);
                      }}
                      style={[styles.durationOption, subtitleBackgroundOpacity === opacity && styles.optionSelected]}
                    >
                      <Text style={[styles.optionText, subtitleBackgroundOpacity === opacity && styles.optionTextSelected]}>
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.subtitleLabel}>{t("videoStudioUi.srtText", "SRT text")}</Text>
                <TextInput
                  style={styles.subtitleInput}
                  placeholder={"1\\n00:00:00,000 --> 00:00:03,000\\nSalom, CREOVA!\\n\\n2\\n00:00:03,500 --> 00:00:06,000\\nIkkinchi satr"}
                  placeholderTextColor="#8290A5"
                  value={subtitleSrt}
                  onChangeText={(value) => {
                    setSubtitleSrt(value);
                    setPendingGenerationId(null);
                  }}
                  multiline
                  editable={!loading}
                  textAlignVertical="top"
                  maxLength={200000}
                />
                <Text style={styles.helper}>
                  Avtomatik nutqni matnga aylantirish va tarjima hozircha pullik API ruxsati talab qilgani sababli o‘chiq. Tayyor SRT faylini yuklab, tanlangan 48 tildan birida videoga joylash mumkin.
                </Text>
              </>
            )}
          </>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        style={[styles.generateButton, loading && styles.buttonDisabled]}
        onPress={() => void handleGenerate()}
        disabled={loading || durationSeconds > 15}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.generateButtonText}>✦ {t("aiVideo.generateButton", "Generate video")}</Text>
        )}
      </Pressable>

      {videoId && (
        <View style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <Text style={styles.sectionTitle}>{t("aiVideo.statusTitle", "Video status")}</Text>
            <Text style={styles.statusPill}>
              {readableStatus(status)}
            </Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${progress}%` },
              ]}
            />
          </View>
          <Text style={styles.helper}>
            {Math.round(progress)}% · {durationSeconds} soniya · {aspectRatio}
          </Text>

          {loading && (
            <ActivityIndicator
              color="#7C9CFF"
              style={styles.loader}
            />
          )}

          {status === "completed" && videoUrl && (
            <View style={styles.videoContainer}>
              <VideoView
                player={player}
                style={styles.video}
                nativeControls
                contentFit="contain"
              />
            </View>
          )}

          {status === "completed" && videoUrl && (
            <Pressable
              accessibilityRole="link"
              style={styles.downloadButton}
              onPress={() => {
                void Linking.openURL(videoUrl).catch((error) => {
                  Alert.alert(
                    "Video ochilmadi",
                    error instanceof Error
                      ? error.message
                      : "Video havolasini ochib bo‘lmadi.",
                  );
                });
              }}
            >
              <Text style={styles.downloadButtonText}>
                Videoni ochish · MP4
              </Text>
            </Pressable>
          )}

          {status !== "completed" && status !== "failed" && status !== "cancelled" && !loading && generationId && videoId && (
            <Pressable
              accessibilityRole="button"
              style={styles.retryButton}
              onPress={() => void handleRetryStatus()}
            >
              <Text style={styles.downloadButtonText}>{t("videoStudioUi.checkStatus", "Check status again")}</Text>
            </Pressable>
          )}

          <Text style={styles.videoId} numberOfLines={2}>
            Generation ID: {generationId ?? videoId}
          </Text>
        </View>
      )}

      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>{t("videoStudioUi.limitsTitle", "Current integration limits")}</Text>
        <Text style={styles.noticeText}>
          Bepul sinov: 60 soniya, 9:16 format. CREOVA FFmpeg yordamida matnli sahnalarni MP4 ga aylantiradi; tashqi AI-video krediti va CREOVA coin sarflanmaydi. Bu haqiqiy AI-kino lavhalari emas, matnli slayd/animatsiya uslubidagi video. Subtitrlar bu bepul sinovda o‘chiq. 15 soniyadan uzun haqiqiy AI-klipli videolar yangi pullik provayder ulanmaguncha o‘chiq.
        </Text>
      </View>

      {(videoId || prompt.length > 0) && !loading && (
        <Pressable
          accessibilityRole="button"
          style={styles.resetButton}
          onPress={handleReset}
        >
          <Text style={styles.resetButtonText}>{t("videoStudioUi.newVideo", "Start a new video")}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0B1020",
  },
  container: {
    padding: 20,
    paddingTop: 58,
    paddingBottom: 48,
  },
  eyebrow: {
    color: "#8FA8FF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2.2,
    textAlign: "center",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 8,
  },
  subtitle: {
    color: "#9BA8BD",
    fontSize: 15,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 28,
  },
  section: {
    marginBottom: 24,
  },

  subtitleToggle: {
    borderWidth: 1,
    borderColor: "#2A3650",
    backgroundColor: "#141D31",
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
  },
  subtitleLabel: {
    color: "#D5DFF0",
    fontSize: 13,
    fontWeight: "800",
    marginTop: 14,
    marginBottom: 8,
  },
  languageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  languageOption: {
    borderWidth: 1,
    borderColor: "#2A3650",
    backgroundColor: "#141D31",
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  languageText: {
    color: "#B9C5D8",
    fontSize: 12,
    fontWeight: "600",
  },
  subtitleInput: {
    minHeight: 150,
    maxHeight: 280,
    borderWidth: 1,
    borderColor: "#2A3650",
    borderRadius: 12,
    backgroundColor: "#141D31",
    color: "#FFFFFF",
    padding: 12,
    fontSize: 13,
    lineHeight: 20,
  },

  sectionTitle: {
    color: "#F2F5FC",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 12,
  },
  input: {
    minHeight: 132,
    borderWidth: 1,
    borderColor: "#2A3650",
    borderRadius: 16,
    backgroundColor: "#141D31",
    color: "#FFFFFF",
    padding: 15,
    fontSize: 15,
    lineHeight: 22,
  },
  helper: {
    color: "#8997AE",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  durationOption: {
    borderWidth: 1,
    borderColor: "#2A3650",
    backgroundColor: "#141D31",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  ratioOption: {
    borderWidth: 1,
    borderColor: "#2A3650",
    backgroundColor: "#141D31",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionSelected: {
    borderColor: "#7894FF",
    backgroundColor: "#1A2A4A",
  },
  optionDisabled: {
    opacity: 0.55,
  },
  optionText: {
    color: "#B9C5D8",
    fontSize: 14,
    fontWeight: "700",
  },
  optionTextSelected: {
    color: "#FFFFFF",
  },
  ratioValue: {
    color: "#92A7D8",
    fontSize: 12,
    fontWeight: "700",
  },
  generateButton: {
    minHeight: 54,
    borderRadius: 15,
    backgroundColor: "#4169E1",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  generateButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  statusCard: {
    marginTop: 24,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#2A3650",
    backgroundColor: "#141D31",
  },
  statusHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  statusPill: {
    color: "#C8D5FF",
    fontSize: 12,
    fontWeight: "800",
  },
  progressTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: "#29354D",
    overflow: "hidden",
    marginTop: 12,
  },
  progressFill: {
    height: 8,
    borderRadius: 8,
    backgroundColor: "#7894FF",
  },
  loader: {
    marginTop: 16,
  },
  videoContainer: {
    marginTop: 16,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  video: {
    width: "100%",
    height: 240,
  },
  retryButton: {
    marginTop: 12,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#4566B5",
    alignItems: "center",
    justifyContent: "center",
  },
  downloadButton: {
    marginTop: 12,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#4566B5",
    alignItems: "center",
    justifyContent: "center",
  },
  downloadButtonText: {
    color: "#D6E0FF",
    fontWeight: "800",
  },
  videoId: {
    color: "#71809A",
    fontSize: 11,
    marginTop: 12,
  },
  notice: {
    marginTop: 28,
    padding: 15,
    borderRadius: 14,
    backgroundColor: "#191F2E",
    borderWidth: 1,
    borderColor: "#3C4559",
  },
  noticeTitle: {
    color: "#E8D49B",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 7,
  },
  noticeText: {
    color: "#AAB5C8",
    fontSize: 12,
    lineHeight: 19,
  },
  resetButton: {
    alignItems: "center",
    padding: 15,
    marginTop: 8,
  },
  resetButtonText: {
    color: "#A9BFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
