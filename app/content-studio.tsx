import { useCallback, useEffect, useState } from "react";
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
import { router, useLocalSearchParams } from "expo-router";
import { supabase } from "../services/supabase";
import { useTranslation } from "react-i18next";

type ContentStatus =
  | "idea"
  | "researching"
  | "script_ready"
  | "awaiting_review"
  | "ready_to_publish"
  | "uploading"
  | "upload_unknown"
  | "uploaded"
  | "rejected"
  | "failed";

type VideoGeneration = { id: string; prompt: string; created_at: string };

type ContentItem = {
  id: string;
  topic: string;
  status: ContentStatus;
  script: string;
  title: string;
  description: string;
  tags: string[];
  source_urls: string[];
  publish_privacy: "private" | "unlisted" | "public";
  created_at: string;
};

const STATUS_LABELS: Record<ContentStatus, string> = {
  idea: "G‘oya",
  researching: "Manbalar tekshirilmoqda",
  script_ready: "Ssenariy tayyor",
  awaiting_review: "Tasdiq kutilmoqda",
  ready_to_publish: "Yuklashga tayyor",
  uploading: "YouTube’ga yuklanmoqda",
  upload_unknown: "Yuklash holati noaniq — tekshiring",
  uploaded: "Yuklangan",
  rejected: "Rad etilgan",
  failed: "Xatolik",
};

export default function ContentStudioScreen() {
  const { t } = useTranslation();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [script, setScript] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [sourcesText, setSourcesText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [researching, setResearching] = useState(false);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [researchArticles, setResearchArticles] = useState<{ source: string; title: string; link: string; publishedAt: string; summary: string; duplicateRisk?: boolean }[]>([]);
  const [youtubeConnected, setYoutubeConnected] = useState(false);
  const [youtubeChannel, setYoutubeChannel] = useState<string | null>(null);
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [completedVideos, setCompletedVideos] = useState<VideoGeneration[]>([]);
  const [selectedGenerationId, setSelectedGenerationId] = useState<string | null>(null);
  const params = useLocalSearchParams<{ youtube?: string; reason?: string }>();
  const selected = items.find((item) => item.id === selectedId) ?? null;

  const fillEditor = useCallback((item: ContentItem) => {
    setSelectedGenerationId(null);
    setSelectedId(item.id);
    setTopic(item.topic);
    setScript(item.script ?? "");
    setTitle(item.title ?? "");
    setDescription(item.description ?? "");
    setTagsText((item.tags ?? []).join(", "));
    setSourcesText((item.source_urls ?? []).join("\n"));
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("content_items")
      .select("id,topic,status,script,title,description,tags,source_urls,publish_privacy,created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      Alert.alert("CREOVA", t("contentUi.loadFailed", "Could not load content projects: ") + error.message);
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as ContentItem[];
    setItems(rows);
    const { data: videoRows } = await supabase
      .from("generation_history")
      .select("id,prompt,created_at")
      .eq("type", "video")
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(10);
    setCompletedVideos((videoRows ?? []) as VideoGeneration[]);
    if (rows[0]) fillEditor(rows[0]);
    setLoading(false);
  }, [fillEditor]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadItems();
  }, [loadItems]);

  const loadYoutubeStatus = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke("youtube-connection-status", { body: {} });
    if (!error && data?.success) {
      setYoutubeConnected(Boolean(data.connected));
      setYoutubeChannel(data.connection?.channelTitle ?? null);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadYoutubeStatus();
    if (params.youtube === "connected") {
      Alert.alert("YouTube ulandi", "YouTube hisobingiz CREOVA'ga ulandi.");
    } else if (params.youtube === "error") {
      Alert.alert("YouTube ulanishi", "Ulanish yakunlanmadi. Google OAuth sozlamalarini tekshiring.");
    }
  }, [loadYoutubeStatus, params.youtube, params.reason]);

  async function connectYoutube() {
    setYoutubeLoading(true);
    const { data, error } = await supabase.functions.invoke("youtube-oauth-start", { body: {} });
    setYoutubeLoading(false);
    if (error || !data?.success || !data.authorizationUrl) {
      Alert.alert("YouTube", error?.message ?? data?.error ?? t("contentUi.connectFailed", "Could not start the connection."));
      return;
    }
    try {
      await Linking.openURL(data.authorizationUrl);
    } catch {
      Alert.alert("YouTube", t("contentUi.oauthOpenFailed", "Could not open the Google authorization page."));
    }
  }

  async function disconnectYoutube() {
    Alert.alert("YouTube ulanishini uzish", "CREOVA saqlagan YouTube tokenini bekor qilasizmi?", [
      { text: "Bekor qilish", style: "cancel" },
      { text: "Ulanishni uzish", style: "destructive", onPress: async () => {
        const { data, error } = await supabase.functions.invoke("youtube-disconnect", { body: {} });
        if (error || !data?.success) {
          Alert.alert("YouTube", error?.message ?? data?.error ?? t("contentUi.disconnectFailed", "Could not disconnect."));
          return;
        }
        setYoutubeConnected(false);
        setYoutubeChannel(null);
      } },
    ]);
  }

  async function findTopics() {
    setResearching(true);
    const { data, error } = await supabase.functions.invoke("content-research", { body: {} });
    setResearching(false);
    if (error || !data?.success) {
      Alert.alert(t("contentUi.topicSearch", "Topic search"), error?.message ?? data?.error ?? t("contentUi.sourcesFailed", "Could not load sources."));
      return;
    }
    setResearchArticles(data.articles ?? []);
    if (!data.articles?.length) Alert.alert(t("contentUi.noResultsTitle", "No results"), t("contentUi.noArticles", "No articles were returned by RSS sources yet."));
  }

  async function createIdea() {
    const cleanTopic = topic.trim();
    if (selectedId || cleanTopic.length < 3) {
      Alert.alert(t("contentUi.enterTopic", "Enter a topic"), t("contentUi.topicMinLength", "Enter at least 3 characters for a new idea. First select New idea."));
      return;
    }
    setSaving(true);
    const { data, error } = await supabase
      .from("content_items")
      .insert({ topic: cleanTopic, channel_name: "TURFA OLAM", status: "idea", source_urls: sourcesText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean).slice(0, 20) })
      .select("id,topic,status,script,title,description,tags,source_urls,publish_privacy,created_at")
      .single();
    setSaving(false);
    if (error) {
      Alert.alert("CREOVA", t("contentUi.saveIdeaFailed", "Could not save the idea: ") + error.message);
      return;
    }
    const item = data as ContentItem;
    setItems((current) => [item, ...current]);
    fillEditor(item);
  }

  function newIdea() {
    setSelectedGenerationId(null);
    setSelectedId(null);
    setTopic("");
    setScript("");
    setTitle("");
    setDescription("");
    setTagsText("");
    setSourcesText("");
  }

  async function saveDraft() {
    if (!selectedId) {
      Alert.alert("CREOVA", t("contentUi.saveFirst", "Save the idea first."));
      return;
    }
    if (topic.trim().length < 3) {
      Alert.alert("CREOVA", t("contentUi.topicTooShort", "The topic must contain at least 3 characters."));
      return;
    }
    setSaving(true);
    const sourceUrls = sourcesText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean).slice(0, 20);
    const tags = tagsText.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 30);
    const { data, error } = await supabase
      .from("content_items")
      .update({
        topic: topic.trim(),
        script,
        title,
        description,
        tags,
        source_urls: sourceUrls,
        status: script.trim() ? "script_ready" : "idea",
        updated_at: new Date().toISOString(),
      })
      .eq("id", selectedId)
      .select("id,topic,status,script,title,description,tags,source_urls,publish_privacy,created_at")
      .single();
    setSaving(false);
    if (error) {
      Alert.alert("CREOVA", "Saqlashda xatolik: " + error.message);
      return;
    }
    const item = data as ContentItem;
    setItems((current) => current.map((entry) => entry.id === item.id ? item : entry));
    Alert.alert("Saqlandi", "Kontent loyihasi CREOVA ichida saqlandi.");
  }

  async function generateAiDraft() {
    if (!selectedId) return;
    setAiDrafting(true);
    const { data, error } = await supabase.functions.invoke("content-ai-draft", {
      body: { contentItemId: selectedId },
    });
    setAiDrafting(false);
    if (error || !data?.success) {
      Alert.alert("AI ssenariy", error?.message ?? data?.error ?? "AI provayderi hozircha ishlamaydi.");
      return;
    }
    setTitle(data.title ?? "");
    setScript(data.script ?? "");
    setDescription(data.description ?? "");
    setTagsText(Array.isArray(data.tags) ? data.tags.join(", ") : "");
    setItems((current) => current.map((item) => item.id === selectedId ? {
      ...item,
      title: data.title ?? "",
      script: data.script ?? "",
      description: data.description ?? "",
      tags: Array.isArray(data.tags) ? data.tags : [],
      status: "script_ready",
    } : item));
    Alert.alert(t("contentUi.ready", "Ready"), "AI ssenariy loyihaga saqlandi. Faktlarni manbalar bilan tekshiring.");
  }

  async function markForReview() {
    if (!selectedId || !script.trim() || !title.trim()) {
      Alert.alert(t("contentUi.incompleteTitle", "Missing information"), t("contentUi.incompleteReview", "Enter a script and title before submitting for review."));
      return;
    }
    setSaving(true);
    const tags = tagsText.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 30);
    const sourceUrls = sourcesText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean).slice(0, 20);
    const { error } = await supabase
      .from("content_items")
      .update({
        topic: topic.trim(),
        script,
        title,
        description,
        tags,
        source_urls: sourceUrls,
        status: "awaiting_review",
        updated_at: new Date().toISOString(),
      })
      .eq("id", selectedId);
    setSaving(false);
    if (error) {
      Alert.alert("CREOVA", t("contentUi.statusUpdateFailed", "Could not update status: ") + error.message);
      return;
    }
    setItems((current) => current.map((item) => item.id === selectedId ? {
      ...item, topic: topic.trim(), script, title, description, tags, source_urls: sourceUrls, status: "awaiting_review",
    } : item));
    Alert.alert("Tayyor", t("contentUi.reviewSubmitted", "The project was submitted for review. Nothing was uploaded to YouTube."));
  }

  async function requestYoutubeUpload() {
    if (!selectedId || !selectedGenerationId || !selected || !youtubeConnected) {
      Alert.alert("YouTube", "Kontent loyihasi, tayyor video va ulangan kanal kerak.");
      return;
    }
    if (!["awaiting_review", "ready_to_publish"].includes(selected.status)) {
      Alert.alert("YouTube", t("contentUi.reviewFirst", "Submit the project for review first."));
      return;
    }
    Alert.alert(
      "YouTube'ga yuklashni tasdiqlang",
      "Tanlangan video YouTube kanaliga PRIVATE (faqat siz ko‘rasiz) holatida yuklanadi. CREOVA coin sarflamaydi. Davom etasizmi?",
      [
        { text: "Bekor qilish", style: "cancel" },
        { text: "Yuklash", style: "default", onPress: async () => {
          setSaving(true);
          const { data, error } = await supabase.functions.invoke("youtube-upload", {
            body: { contentItemId: selectedId, generationId: selectedGenerationId, confirmed: true },
          });
          setSaving(false);
          if (error || !data?.success) {
            if (data?.status === "upload_unknown") {
              setItems((current) => current.map((item) => item.id === selectedId ? { ...item, status: "upload_unknown" } : item));
            }
            Alert.alert("YouTube yuklash", error?.message ?? data?.error ?? "Yuklash amalga oshmadi.");
            return;
          }
          setItems((current) => current.map((item) => item.id === selectedId ? { ...item, status: "uploaded" } : item));
          Alert.alert("Yuklandi", "Video YouTube'ga joylandi: " + data.url);
        } },
      ],
    );
  }

  async function deleteIdea() {
    if (!selectedId) return;
    Alert.alert(t("contentUi.deleteIdeaTitle", "Delete idea"), t("contentUi.deleteIdeaConfirm", "Do you want to delete this content project?"), [
      { text: "Bekor qilish", style: "cancel" },
      {
        text: "O‘chirish",
        style: "destructive",
        onPress: async () => {
          const id = selectedId;
          const { error } = await supabase.from("content_items").delete().eq("id", id);
          if (error) {
            Alert.alert("CREOVA", t("contentUi.deleteFailed", "Could not delete: ") + error.message);
            return;
          }
          setItems((current) => current.filter((item) => item.id !== id));
          newIdea();
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}><Text style={styles.back}>← {t("common.back", "Back")}</Text></Pressable>
        <Text style={styles.heading}>{t("contentUi.title", "Content Studio")}</Text>
        <Text style={styles.subtitle}>{t("contentUi.subtitle", "Content plans and scripts for TURFA OLAM.")}</Text>
      </View>

      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>{t("contentUi.safeMode", "Safe mode")}</Text>
        <Text style={styles.noticeText}>{t("contentUi.safeModeText", "This section currently saves ideas and scripts only. Paid AI calls, coin spending, and YouTube uploads are disabled.")}</Text>
      </View>

      <View style={styles.youtubeCard}>
        <Text style={styles.noticeTitle}>{t("contentUi.youtubeAccount", "Your YouTube account")}</Text>
        <Text style={styles.noticeText}>
          {youtubeConnected ? (youtubeChannel ? "Ulangan kanal: " + youtubeChannel : "YouTube hisobi ulangan.") : "Hozircha YouTube hisobi ulanmagan."}
        </Text>
        {youtubeConnected ? (
          <Pressable style={styles.youtubeButton} onPress={disconnectYoutube} disabled={youtubeLoading}>
            <Text style={styles.youtubeButtonText}>{t("contentUi.disconnect", "Disconnect")}</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.youtubeButton} onPress={connectYoutube} disabled={youtubeLoading}>
            <Text style={styles.youtubeButtonText}>{youtubeLoading ? t("contentUi.checking", "Checking...") : t("contentUi.connectYoutube", "Connect YouTube account")}</Text>
          </Pressable>
        )}
        <Text style={styles.youtubeHint}>OAuth kalitlari sozlangach, faqat tayyor CREOVA videosini har safar alohida tasdiqlab PRIVATE holatida yuklash mumkin.</Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t("contentUi.projects", "Projects")}</Text>
        <Pressable style={styles.smallButton} onPress={newIdea}><Text style={styles.smallButtonText}>+ {t("contentUi.newIdea", "New idea")}</Text></Pressable>
      </View>
      <Pressable style={styles.secondaryButton} onPress={findTopics} disabled={researching}>
        <Text style={styles.secondaryButtonText}>{researching ? t("contentUi.researching", "Checking free sources...") : t("contentUi.findTopics", "Find topics from free sources")}</Text>
      </Pressable>
      {researchArticles.length > 0 ? (
        <View style={styles.researchList}>
          <Text style={styles.sectionTitle}>{t("contentUi.topicCandidates", "Topic candidates")}</Text>
          {researchArticles.map((article, index) => (
            <Pressable key={article.link + index} style={styles.researchItem} onPress={() => { newIdea(); setTopic(article.title); setSourcesText(article.link); }}>
              <Text style={styles.researchSource}>{article.source}</Text>
              <Text style={styles.researchTitle}>{article.title}</Text>
              {article.duplicateRisk ? <Text style={styles.duplicateWarning}>{t("contentUi.duplicateWarning", "Similar to an earlier idea — check for repetition")}</Text> : null}
              <Text style={styles.researchAction}>{t("contentUi.createProject", "Create a project from this topic →")}</Text>
            </Pressable>
          ))}
          <Text style={styles.footer}>{t("contentUi.rssDisclaimer", "These are initial RSS signals, not verified facts. Check important information against at least two independent sources before using it in a script.")}</Text>
        </View>
      ) : null}

      {loading ? <ActivityIndicator color="#34D399" /> : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.itemsRow}>
          {items.map((item) => (
            <Pressable key={item.id} style={[styles.itemChip, selectedId === item.id && styles.itemChipActive]} onPress={() => fillEditor(item)}>
              <Text style={styles.itemChipTitle} numberOfLines={1}>{item.topic}</Text>
              <Text style={styles.itemChipStatus}>{STATUS_LABELS[item.status]}</Text>
            </Pressable>
          ))}
          {items.length === 0 ? <Text style={styles.empty}>{t("contentUi.noIdeas", "No ideas yet. Add your first topic.")}</Text> : null}
        </ScrollView>
      )}

      <View style={styles.form}>
        <Text style={styles.label}>{t("contentUi.topic", "Topic")}</Text>
        <TextInput value={topic} onChangeText={setTopic} placeholder={t("contentUi.topicPlaceholder", "For example: Artificial intelligence news around the world")} placeholderTextColor="#64748B" style={styles.input} />
        {!selectedId ? (
          <Pressable style={styles.primaryButton} onPress={createIdea} disabled={saving}>
            <Text style={styles.primaryButtonText}>{saving ? t("common.loading", "Saving...") : t("contentUi.createIdea", "Create idea")}</Text>
          </Pressable>
        ) : (
          <>
            <Text style={styles.label}>{t("contentUi.videoTitle", "Video title")}</Text>
            <TextInput value={title} onChangeText={setTitle} placeholder={t("contentUi.titlePlaceholder", "An engaging, clear title")} placeholderTextColor="#64748B" style={styles.input} />
            <Text style={styles.label}>{t("contentUi.script", "Script")}</Text>
            <TextInput value={script} onChangeText={setScript} placeholder={t("contentUi.scriptPlaceholder", "Text for the video...")} placeholderTextColor="#64748B" style={[styles.input, styles.multiline]} multiline textAlignVertical="top" />
            <Text style={styles.label}>{t("contentUi.description", "Description")}</Text>
            <TextInput value={description} onChangeText={setDescription} placeholder={t("contentUi.descriptionPlaceholder", "YouTube description")} placeholderTextColor="#64748B" style={[styles.input, styles.multilineSmall]} multiline textAlignVertical="top" />
            <Text style={styles.label}>{t("contentUi.tags", "Tags (comma-separated)")}</Text>
            <TextInput value={tagsText} onChangeText={setTagsText} placeholder="yangiliklar, texnologiya, dunyo" placeholderTextColor="#64748B" style={styles.input} />
            <Text style={styles.label}>{t("contentUi.sources", "Source URLs (one per line)")}</Text>
            <TextInput value={sourcesText} onChangeText={setSourcesText} placeholder="https://..." placeholderTextColor="#64748B" style={[styles.input, styles.multilineSmall]} multiline textAlignVertical="top" autoCapitalize="none" />
            <Pressable style={styles.primaryButton} onPress={saveDraft} disabled={saving}>
              <Text style={styles.primaryButtonText}>{saving ? t("common.loading", "Saving...") : t("contentUi.saveChanges", "Save changes")}</Text>
            </Pressable>
            <Pressable style={styles.aiButton} onPress={generateAiDraft} disabled={aiDrafting || saving}>
              <Text style={styles.aiButtonText}>{aiDrafting ? "AI tayyorlamoqda..." : "GPT / Claude yordamida ssenariy"}</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={markForReview} disabled={saving}>
              <Text style={styles.secondaryButtonText}>{t("contentUi.submitReview", "Submit for review")}</Text>
            </Pressable>
            {youtubeConnected && selected?.status === "awaiting_review" ? (
              <View style={styles.uploadPanel}>
                <Text style={styles.label}>CREOVA&#39;dagi tayyor videoni tanlang</Text>
                {completedVideos.map((video) => (
                  <Pressable key={video.id} style={[styles.videoChoice, selectedGenerationId === video.id && styles.videoChoiceActive]} onPress={() => setSelectedGenerationId(video.id)}>
                    <Text style={styles.videoChoiceText}>{video.prompt?.slice(0, 70) || "CREOVA video"} · {new Date(video.created_at).toLocaleDateString()}</Text>
                    <Text style={styles.videoChoiceMeta}>{selectedGenerationId === video.id ? "Tanlandi" : "Tanlash"}</Text>
                  </Pressable>
                ))}
                {completedVideos.length === 0 ? <Text style={styles.empty}>{t("contentUi.noReadyVideos", "No completed videos are available to upload yet.")}</Text> : null}
                <Text style={styles.youtubeHint}>Maxfiylik: PRIVATE. Ommaga chiqarish alohida sozlama va tasdiq bilan amalga oshiriladi.</Text>
                <Pressable style={styles.primaryButton} onPress={requestYoutubeUpload} disabled={saving || !selectedGenerationId}>
                  <Text style={styles.primaryButtonText}>{saving ? "Yuklanmoqda..." : "Tasdiqlab YouTube'ga yuklash"}</Text>
                </Pressable>
              </View>
            ) : null}
            <Pressable style={styles.deleteButton} onPress={deleteIdea}><Text style={styles.deleteText}>{t("contentUi.deleteProject", "Delete project")}</Text></Pressable>
          </>
        )}
      </View>
      <Text style={styles.footer}>{t("contentUi.nextSteps", "Next steps: free source collection, duplicate-topic detection, an AI provider adapter, and YouTube OAuth. Each will be tested separately.")}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0F172A" },
  content: { padding: 18, paddingBottom: 40 },
  header: { marginBottom: 18 },
  back: { color: "#34D399", fontWeight: "700", marginBottom: 16 },
  heading: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  subtitle: { color: "#94A3B8", marginTop: 6, fontSize: 14 },
  notice: { backgroundColor: "#172554", borderColor: "#1D4ED8", borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 22 },
  noticeTitle: { color: "#BFDBFE", fontWeight: "800", marginBottom: 5 },
  noticeText: { color: "#DBEAFE", fontSize: 13, lineHeight: 19 },
  youtubeCard: { backgroundColor: "#1E293B", borderColor: "#334155", borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 22 },
  youtubeButton: { backgroundColor: "#1D4ED8", borderRadius: 9, padding: 12, alignItems: "center", marginTop: 12 },
  youtubeButtonText: { color: "#FFFFFF", fontWeight: "800" },
  youtubeHint: { color: "#94A3B8", fontSize: 12, lineHeight: 17, marginTop: 9 },
  uploadPanel: { marginTop: 12, paddingTop: 12, borderTopColor: "#334155", borderTopWidth: 1 },
  videoChoice: { backgroundColor: "#0F172A", borderColor: "#475569", borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 7 },
  videoChoiceActive: { borderColor: "#34D399" },
  videoChoiceText: { color: "#E2E8F0", fontSize: 12 },
  videoChoiceMeta: { color: "#34D399", fontSize: 11, marginTop: 5, fontWeight: "700" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  smallButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 9, backgroundColor: "#064E3B" },
  smallButtonText: { color: "#A7F3D0", fontWeight: "700" },
  itemsRow: { flexGrow: 0, marginBottom: 16 },
  researchList: { marginTop: 14, marginBottom: 16, gap: 9 },
  researchItem: { backgroundColor: "#1E293B", borderColor: "#334155", borderWidth: 1, borderRadius: 10, padding: 12 },
  researchSource: { color: "#34D399", fontSize: 11, fontWeight: "800", marginBottom: 4 },
  researchTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  researchAction: { color: "#93C5FD", fontSize: 12, marginTop: 7 },
  duplicateWarning: { color: "#FBBF24", fontSize: 11, marginTop: 6 },
  itemChip: { width: 190, backgroundColor: "#1E293B", borderColor: "#334155", borderWidth: 1, borderRadius: 10, padding: 12, marginRight: 9 },
  itemChipActive: { borderColor: "#34D399" },
  itemChipTitle: { color: "#FFFFFF", fontWeight: "700" },
  itemChipStatus: { color: "#94A3B8", fontSize: 12, marginTop: 5 },
  empty: { color: "#94A3B8", paddingVertical: 10 },
  form: { backgroundColor: "#1E293B", borderColor: "#334155", borderWidth: 1, borderRadius: 14, padding: 15 },
  label: { color: "#CBD5E1", fontWeight: "700", marginBottom: 7, marginTop: 13 },
  input: { backgroundColor: "#0F172A", color: "#FFFFFF", borderColor: "#475569", borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  multiline: { minHeight: 190 },
  multilineSmall: { minHeight: 90 },
  primaryButton: { backgroundColor: "#059669", borderRadius: 10, padding: 14, alignItems: "center", marginTop: 16 },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "800" },
  aiButton: { backgroundColor: "#312E81", borderRadius: 10, padding: 13, alignItems: "center", marginTop: 10 },
  aiButtonText: { color: "#E0E7FF", fontWeight: "700" },
  secondaryButton: { borderColor: "#34D399", borderWidth: 1, borderRadius: 10, padding: 13, alignItems: "center", marginTop: 10 },
  secondaryButtonText: { color: "#A7F3D0", fontWeight: "700" },
  deleteButton: { alignItems: "center", padding: 12, marginTop: 8 },
  deleteText: { color: "#FCA5A5", fontWeight: "600" },
  footer: { color: "#64748B", fontSize: 12, lineHeight: 18, marginTop: 18 },
});
