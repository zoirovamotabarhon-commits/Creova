import React from "react";
import { router } from "expo-router";
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Galaxy3D from "../components/Galaxy3D";
import { FEATURES } from "../constants/features";
import { useTranslation } from "react-i18next";

const FEATURE_ROUTES: Record<string, string> = {
  "AI Chat": "/ai-chat",
  "AI Image": "/ai-image",
  "AI Video": "/ai-video",
  "AI Music": "/ai-music",
  "AI Voice": "/ai-voice",
  "AI Code": "/ai-code",
  "AI Vision": "/ai-vision",
  "Kontent Studio": "/content-studio",
};

const FEATURE_META: Record<string, { color: string; symbol: string; title: string; hintKey: string; titleKey: string }> = {
  "AI Chat": { color: "#A9B8FF", symbol: "✧", title: "NEBULA / 01", titleKey: "chat", hintKey: "chatHint" },
  "AI Image": { color: "#FFB18C", symbol: "◈", title: "ORION / 02", titleKey: "image", hintKey: "imageHint" },
  "AI Video": { color: "#83E9E1", symbol: "▷", title: "PULSAR / 03", titleKey: "video", hintKey: "videoHint" },
  "AI Music": { color: "#F4D18B", symbol: "♫", title: "LYRA / 04", titleKey: "music", hintKey: "musicHint" },
  "AI Voice": { color: "#9ED5FF", symbol: "〰", title: "ECHO / 05", titleKey: "voice", hintKey: "voiceHint" },
  "AI Code": { color: "#C7F18E", symbol: "⌘", title: "QUANTUM / 06", titleKey: "code", hintKey: "codeHint" },
  "AI Vision": { color: "#E9A9FF", symbol: "◎", title: "LUMEN / 07", titleKey: "vision", hintKey: "visionHint" },
  "Kontent Studio": { color: "#FFC28D", symbol: "✦", title: "COSMOS / 08", titleKey: "content", hintKey: "contentHint" },
};

export default function DashboardScreen() {
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.brandLockup}>
            <View style={styles.brandGlyph}><Text style={styles.brandGlyphText}>✦</Text></View>
            <View>
              <Text style={styles.brand}>CREOVA</Text>
              <Text style={styles.brandSub}>{t("home.brandTagline", "EXPLORE THE IMPOSSIBLE")}</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("home.settings", "Settings")}
            style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
            onPress={() => router.push("/settings")}
          >
            <Text style={styles.settingsGlyph}>☷</Text>
          </Pressable>
        </View>

        <View style={styles.heroIntro}>
          <View style={styles.livePill}><View style={styles.liveDot} /><Text style={styles.liveText}>{t("home.galaxyActive", "GALAXY ACTIVE")}</Text></View>
          <Text style={styles.heroEyebrow}>{t("home.eyebrow", "WELCOME TO INFINITY")}</Text>
          <Text style={styles.heroTitle}>{t("home.heroTitle", "YOUR MIND —\nA NEW UNIVERSE.")}</Text>
          <Text style={styles.heroDescription}>{t("home.heroDescription", "Every idea is a new galaxy. Explore it with CREOVA.")}</Text>
        </View>

        <Galaxy3D height={Math.min(420, Math.max(320, width * 0.96))} />

        <View style={styles.exploreRow}>
          <View>
            <Text style={styles.sectionEyebrow}>{t("home.mapEyebrow", "COSMIC MAP")}</Text>
            <Text style={styles.sectionTitle}>{t("home.exploreTitle", "Which world will you explore?")}</Text>
          </View>
          <View style={styles.coordinates}>
            <Text style={styles.coordinatesTop}>{t("home.coordinateLabel", "COORD")}</Text>
            <Text style={styles.coordinatesValue}>09:24:∞</Text>
          </View>
        </View>

        <View style={styles.featureGrid}>
          {FEATURES.map((feature, index) => {
            const meta = FEATURE_META[feature.title];
            const route = FEATURE_ROUTES[feature.title];
            if (!meta || !route) return null;
            return (
              <Pressable
                key={feature.title}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.featureCard,
                  { borderColor: meta.color + "55" },
                  pressed && styles.pressed,
                ]}
                onPress={() => router.push(route as never)}
              >
                <View style={styles.featurePlanetRow}>
                  <View style={[styles.featurePlanet, { borderColor: meta.color + "99", shadowColor: meta.color }]}>
                    <Text style={[styles.featureSymbol, { color: meta.color }]}>{meta.symbol}</Text>
                  </View>
                  <Text style={styles.featureIndex}>{meta.title}</Text>
                </View>
                <Text style={styles.featureTitle}>{t(`home.features.${meta.titleKey}`, feature.title)}</Text>
                <Text style={styles.featureHint}>{t(`home.features.${meta.hintKey}`)}</Text>
                <View style={[styles.featureOrbit, { borderColor: meta.color + "55" }]} />
                <Text style={[styles.featureArrow, { color: meta.color }]}>↗</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.accountPanel}>
          <Text style={styles.accountEyebrow}>{t("home.yourSpacecraft", "YOUR SPACECRAFT")}</Text>
          <Text style={styles.accountTitle}>{t("home.continueJourney", "Continue your journey.")}</Text>
          <View style={styles.accountActions}>
            <Pressable style={styles.accountAction} onPress={() => router.push("/profile")}>
              <Text style={styles.accountActionIcon}>◉</Text>
              <Text style={styles.accountActionText}>{t("home.profile", "Profile")}</Text>
              <Text style={styles.accountArrow}>↗</Text>
            </Pressable>
            <Pressable style={[styles.accountAction, styles.coinAction]} onPress={() => router.push("/coin-shop")}>
              <Text style={styles.accountActionIcon}>✦</Text>
              <Text style={styles.accountActionText}>{t("home.coinShop", "Coin shop")}</Text>
              <Text style={styles.accountArrow}>↗</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.footer}>
          <Text style={styles.footerStar}>✧</Text>
          <Text style={styles.footerText}>{t("home.footer", "THE UNIVERSE IS YOURS TO CREATE")}</Text>
          <Text style={styles.footerBrand}>CREOVA®</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#030611" },
  content: { paddingHorizontal: 17, paddingTop: 16, paddingBottom: 44 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 27 },
  brandLockup: { flexDirection: "row", alignItems: "center", gap: 11 },
  brandGlyph: { width: 39, height: 39, borderRadius: 20, borderWidth: 1, borderColor: "#6A9DCE", backgroundColor: "#10223D", alignItems: "center", justifyContent: "center" },
  brandGlyphText: { color: "#CDEAFF", fontSize: 20 },
  brand: { color: "#F4F8FF", fontSize: 18, fontWeight: "900", letterSpacing: 4 },
  brandSub: { color: "#7189AA", fontSize: 6, fontWeight: "800", letterSpacing: 1.6, marginTop: 3 },
  settingsButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#0B1528", borderWidth: 1, borderColor: "#263C5D", alignItems: "center", justifyContent: "center" },
  settingsGlyph: { color: "#B9D9F8", fontSize: 21 },
  heroIntro: { alignItems: "center", marginTop: 2, marginBottom: -4 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: "#28516A", backgroundColor: "#0B1B2C", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 30, marginBottom: 18 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#63F4D0" },
  liveText: { color: "#9FEDE1", fontSize: 8, fontWeight: "900", letterSpacing: 1.8 },
  heroEyebrow: { color: "#89A7CE", fontSize: 8, fontWeight: "800", letterSpacing: 2.8 },
  heroTitle: { color: "#F2F7FF", fontSize: 35, lineHeight: 39, fontWeight: "900", letterSpacing: 1.2, textAlign: "center", marginTop: 8, textShadowColor: "#559DFF", textShadowRadius: 18 },
  heroDescription: { color: "#A3B7D2", fontSize: 11, lineHeight: 17, textAlign: "center", maxWidth: 280, marginTop: 9 },
  exploreRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 12, marginBottom: 15 },
  sectionEyebrow: { color: "#7FA0C5", fontSize: 7, fontWeight: "900", letterSpacing: 2.1 },
  sectionTitle: { color: "#F1F6FF", fontSize: 19, fontWeight: "800", marginTop: 5, letterSpacing: -0.3 },
  coordinates: { alignItems: "flex-end" },
  coordinatesTop: { color: "#58789D", fontSize: 6, fontWeight: "900", letterSpacing: 1.4 },
  coordinatesValue: { color: "#A9C7E8", fontSize: 9, fontWeight: "800", marginTop: 3 },
  featureGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  featureCard: { width: "48.5%", minHeight: 126, borderRadius: 17, backgroundColor: "#0A1425CC", borderWidth: 1, padding: 12, justifyContent: "space-between", overflow: "hidden" },
  featurePlanetRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  featurePlanet: { width: 35, height: 35, borderRadius: 18, backgroundColor: "#14233B", borderWidth: 1, alignItems: "center", justifyContent: "center", shadowOpacity: 0.55, shadowRadius: 10, elevation: 4 },
  featureSymbol: { fontSize: 17, fontWeight: "900" },
  featureIndex: { color: "#7188A6", fontSize: 6, fontWeight: "900", letterSpacing: 1 },
  featureTitle: { color: "#F0F6FF", fontSize: 14, fontWeight: "900", marginTop: 11 },
  featureHint: { color: "#91A8C5", fontSize: 8, lineHeight: 12, marginTop: 4, maxWidth: "85%" },
  featureOrbit: { position: "absolute", width: 74, height: 74, borderRadius: 40, borderWidth: 1, right: -35, top: -29, opacity: 0.5 },
  featureArrow: { position: "absolute", right: 11, bottom: 10, fontSize: 14, fontWeight: "900" },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  accountPanel: { marginTop: 23, padding: 17, borderRadius: 18, backgroundColor: "#0B1729", borderWidth: 1, borderColor: "#29415F" },
  accountEyebrow: { color: "#6F93BB", fontSize: 7, fontWeight: "900", letterSpacing: 2 },
  accountTitle: { color: "#ECF5FF", fontSize: 17, fontWeight: "800", marginTop: 7, marginBottom: 14 },
  accountActions: { flexDirection: "row", gap: 9 },
  accountAction: { flex: 1, minHeight: 43, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11, borderRadius: 11, backgroundColor: "#152741" },
  coinAction: { backgroundColor: "#1C3450" },
  accountActionIcon: { color: "#A7D3FF", fontSize: 14, fontWeight: "900" },
  accountActionText: { color: "#EAF4FF", fontSize: 10, fontWeight: "800", flex: 1 },
  accountArrow: { color: "#8EB9E5", fontSize: 13, fontWeight: "900" },
  footer: { marginTop: 28, alignItems: "center" },
  footerStar: { color: "#8DBBEB", fontSize: 21, marginBottom: 5 },
  footerText: { color: "#617B9B", fontSize: 6, fontWeight: "900", letterSpacing: 2 },
  footerBrand: { color: "#38516F", fontSize: 7, fontWeight: "900", letterSpacing: 2, marginTop: 6 },
});
