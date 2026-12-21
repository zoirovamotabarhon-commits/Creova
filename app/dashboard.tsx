import { router } from "expo-router";
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { FEATURES } from "../constants/features";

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

const FEATURE_META: Record<string, { label: string; color: string; symbol: string; hint: string }> = {
  "AI Chat": { label: "SUHBAT", color: "#B6A4FF", symbol: "✳", hint: "Aqlli yordamchi" },
  "AI Image": { label: "TASVIR", color: "#FF9E79", symbol: "◈", hint: "Tasavvurni chizing" },
  "AI Video": { label: "VIDEO", color: "#8DE4D0", symbol: "▶", hint: "G‘oyaga harakat bering" },
  "AI Music": { label: "MUSIQA", color: "#F3C86B", symbol: "♫", hint: "O‘z ohangingizni toping" },
  "AI Voice": { label: "OVOZ", color: "#8CC5FF", symbol: "〰", hint: "Matnni jonlantiring" },
  "AI Code": { label: "KOD", color: "#D6ED82", symbol: "</>", hint: "Yarating va sinang" },
  "AI Vision": { label: "TAHLIL", color: "#F2A7CF", symbol: "◎", hint: "Rasmni anglang" },
  "Kontent Studio": { label: "STUDIO", color: "#FFA96B", symbol: "✦", hint: "Kontentni rejalang" },
};

export default function DashboardScreen() {
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.brandLockup}>
            <View style={styles.brandMark}><View style={styles.brandMarkCore} /></View>
            <View>
              <Text style={styles.brand}>CREOVA</Text>
              <Text style={styles.brandSub}>AI CREATIVE LAB</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sozlamalar"
            style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
            onPress={() => router.push("/settings")}
          >
            <Text style={styles.settingsGlyph}>☷</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroTopLine}>
            <View style={styles.heroTag}><View style={styles.tagDot} /><Text style={styles.heroTagText}>CHEKSIZ IJOD MAYDONI</Text></View>
            <Text style={styles.heroIndex}>01 / 08</Text>
          </View>
          <View pointerEvents="none" style={styles.artwork}>
            <View style={styles.artHalo} />
            <View style={styles.artRingOuter} />
            <View style={styles.artRingInner} />
            <View style={styles.artSphere}>
              <View style={styles.sphereShine} />
              <View style={styles.sphereShade} />
            </View>
            <View style={styles.artSpark}>✳</View>
            <View style={styles.artMiniDot} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroOverline}>ODDIY G‘OYA EMAS.</Text>
            <Text style={styles.heroTitle}>BUYUK{ "\n" }ISH YARAT.</Text>
            <Text style={styles.heroDescription}>Fikringizga shakl bering. Qolganini CREOVA bilan yarating.</Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.heroCta, pressed && styles.ctaPressed]}
              onPress={() => router.push("/ai-chat")}
            >
              <Text style={styles.heroCtaText}>G‘OYANI BOSHLASH</Text>
              <Text style={styles.heroCtaArrow}>↗</Text>
            </Pressable>
          </View>
          <Text style={styles.heroWatermark}>CREATE WITHOUT LIMITS</Text>
        </View>

        <View style={styles.sectionHead}>
          <View>
            <Text style={styles.sectionEyebrow}>SIZNING ASBOBLARINGIZ</Text>
            <Text style={styles.sectionTitle}>Nima yaratamiz?</Text>
          </View>
          <View style={styles.countBadge}><Text style={styles.countText}>08</Text></View>
        </View>

        <View style={styles.featureGrid}>
          {FEATURES.map((feature, index) => {
            const meta = FEATURE_META[feature.title];
            const route = FEATURE_ROUTES[feature.title];
            if (!meta || !route) return null;
            const featured = feature.title === "AI Image" || feature.title === "AI Video";
            return (
              <Pressable
                key={feature.title}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.featureCard,
                  featured && styles.featureCardFeatured,
                  { borderColor: meta.color + "55" },
                  pressed && styles.pressed,
                ]}
                onPress={() => router.push(route as never)}
              >
                <View style={styles.featureTop}>
                  <View style={[styles.featureSymbolWrap, { backgroundColor: meta.color + "20" }]}>
                    <Text style={[styles.featureSymbol, { color: meta.color }]}>{meta.symbol}</Text>
                  </View>
                  <Text style={styles.featureNumber}>0{index + 1}</Text>
                </View>
                <View>
                  <Text style={[styles.featureLabel, { color: meta.color }]}>{meta.label}</Text>
                  <Text style={styles.featureTitle}>{feature.title}</Text>
                  <Text style={styles.featureHint}>{meta.hint}</Text>
                </View>
                <View style={[styles.featureArrow, { backgroundColor: meta.color }]}>
                  <Text style={styles.featureArrowText}>↗</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.bottomPanel}>
          <View style={styles.bottomPanelCopy}>
            <Text style={styles.bottomEyebrow}>CREOVA ACCOUNT</Text>
            <Text style={styles.bottomTitle}>Ijodingiz{ "\n"}bir joyda.</Text>
          </View>
          <View style={styles.bottomActions}>
            <Pressable style={styles.profileAction} onPress={() => router.push("/profile")}>
              <Text style={styles.actionGlyph}>◉</Text>
              <Text style={styles.actionText}>Profil</Text>
              <Text style={styles.actionArrow}>↗</Text>
            </Pressable>
            <Pressable style={styles.coinAction} onPress={() => router.push("/coin-shop")}>
              <Text style={styles.actionGlyph}>✦</Text>
              <Text style={styles.actionText}>Coin do‘koni</Text>
              <Text style={styles.actionArrow}>↗</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.footer}>
          <View style={styles.footerLine} />
          <Text style={styles.footerText}>MADE FOR THE NEXT BIG IDEA</Text>
          <Text style={styles.footerVersion}>CREOVA®</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#090B0A" },
  content: { paddingHorizontal: 19, paddingTop: 18, paddingBottom: 34 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 19 },
  brandLockup: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#D9FF43", alignItems: "center", justifyContent: "center", transform: [{ rotate: "-10deg" }] },
  brandMarkCore: { width: 13, height: 13, borderRadius: 4, borderWidth: 2, borderColor: "#10130B", transform: [{ rotate: "45deg" }] },
  brand: { color: "#F7F8F2", fontSize: 19, fontWeight: "900", letterSpacing: 3.2 },
  brandSub: { color: "#737A6A", fontSize: 7, fontWeight: "800", letterSpacing: 2.1, marginTop: 2 },
  settingsButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#171B15", borderWidth: 1, borderColor: "#30382A", alignItems: "center", justifyContent: "center" },
  settingsGlyph: { color: "#D9FF43", fontSize: 22, fontWeight: "600" },
  hero: { minHeight: 356, borderRadius: 25, backgroundColor: "#D9FF43", padding: 19, overflow: "hidden", marginBottom: 31 },
  heroTopLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", zIndex: 2 },
  heroTag: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "#17200D", borderRadius: 30, paddingHorizontal: 10, paddingVertical: 7 },
  tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#D9FF43" },
  heroTagText: { color: "#E7F8B6", fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  heroIndex: { color: "#53652A", fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  artwork: { position: "absolute", right: -12, top: 42, width: 224, height: 220 },
  artHalo: { position: "absolute", width: 174, height: 174, borderRadius: 87, backgroundColor: "#B5E42A", right: 16, top: 16 },
  artRingOuter: { position: "absolute", width: 220, height: 92, borderRadius: 110, borderWidth: 2, borderColor: "#526A1C", right: -1, top: 64, transform: [{ rotate: "-34deg" }] },
  artRingInner: { position: "absolute", width: 190, height: 76, borderRadius: 100, borderWidth: 1, borderColor: "#7B9E24", right: 12, top: 73, transform: [{ rotate: "35deg" }] },
  artSphere: { position: "absolute", width: 116, height: 116, borderRadius: 58, right: 43, top: 43, backgroundColor: "#202A13", overflow: "hidden", borderWidth: 1, borderColor: "#647D28" },
  sphereShine: { position: "absolute", width: 92, height: 34, borderRadius: 40, backgroundColor: "#8CA83C", top: 12, left: 11, transform: [{ rotate: "-28deg" }] },
  sphereShade: { position: "absolute", width: 130, height: 63, borderRadius: 55, backgroundColor: "#10170B", bottom: -23, left: -7 },
  artSpark: { position: "absolute", color: "#263416", fontSize: 28, right: 23, top: 13 },
  artMiniDot: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: "#263416", left: 23, bottom: 34 },
  heroCopy: { position: "absolute", left: 20, right: 18, bottom: 24, zIndex: 2 },
  heroOverline: { color: "#33451A", fontSize: 10, fontWeight: "900", letterSpacing: 2.2, marginBottom: 4 },
  heroTitle: { color: "#10150B", fontSize: 42, lineHeight: 42, fontWeight: "900", letterSpacing: -1.7 },
  heroDescription: { color: "#3B4A20", fontSize: 11, lineHeight: 16, maxWidth: 225, marginTop: 8, fontWeight: "600" },
  heroCta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#11170B", borderRadius: 13, paddingHorizontal: 14, paddingVertical: 11, width: 177, marginTop: 13 },
  heroCtaText: { color: "#E4FF9B", fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  heroCtaArrow: { color: "#D9FF43", fontSize: 16, fontWeight: "800" },
  ctaPressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  heroWatermark: { position: "absolute", right: 14, bottom: 9, color: "#6C8B20", fontSize: 6, fontWeight: "900", letterSpacing: 1.7 },
  sectionHead: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 15 },
  sectionEyebrow: { color: "#9DA88A", fontSize: 8, fontWeight: "900", letterSpacing: 2 },
  sectionTitle: { color: "#F5F7EF", fontSize: 23, fontWeight: "900", letterSpacing: -0.7, marginTop: 4 },
  countBadge: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#D9FF43", alignItems: "center", justifyContent: "center" },
  countText: { color: "#12170B", fontSize: 11, fontWeight: "900" },
  featureGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 11 },
  featureCard: { width: "48.4%", minHeight: 148, borderRadius: 18, backgroundColor: "#141812", borderWidth: 1, padding: 13, justifyContent: "space-between", overflow: "hidden" },
  featureCardFeatured: { backgroundColor: "#1B2118" },
  featureTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  featureSymbolWrap: { width: 37, height: 37, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  featureSymbol: { fontSize: 20, fontWeight: "900" },
  featureNumber: { color: "#59634F", fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  featureLabel: { fontSize: 7, fontWeight: "900", letterSpacing: 2, marginBottom: 4 },
  featureTitle: { color: "#F4F6EF", fontSize: 16, fontWeight: "900", letterSpacing: -0.3 },
  featureHint: { color: "#929B85", fontSize: 9, marginTop: 4 },
  featureArrow: { position: "absolute", right: 12, bottom: 12, width: 23, height: 23, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  featureArrowText: { color: "#11150C", fontSize: 13, fontWeight: "900" },
  pressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  bottomPanel: { marginTop: 22, borderRadius: 19, padding: 16, backgroundColor: "#171C14", borderWidth: 1, borderColor: "#303A27" },
  bottomPanelCopy: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 13 },
  bottomEyebrow: { color: "#A8B794", fontSize: 8, fontWeight: "900", letterSpacing: 1.8 },
  bottomTitle: { color: "#D9FF43", fontSize: 20, lineHeight: 21, fontWeight: "900", textAlign: "right" },
  bottomActions: { flexDirection: "row", gap: 9 },
  profileAction: { flex: 1, minHeight: 43, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11, borderRadius: 11, backgroundColor: "#242B1E" },
  coinAction: { flex: 1, minHeight: 43, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11, borderRadius: 11, backgroundColor: "#D9FF43" },
  actionGlyph: { color: "#D9FF43", fontSize: 15, fontWeight: "900" },
  actionText: { color: "#F2F4EC", fontSize: 10, fontWeight: "800", flex: 1 },
  actionArrow: { color: "#A8B794", fontSize: 14, fontWeight: "900" },
  coinAction: { flex: 1, minHeight: 43, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11, borderRadius: 11, backgroundColor: "#D9FF43" },
  footer: { marginTop: 25, alignItems: "center" },
  footerLine: { width: 36, height: 2, borderRadius: 1, backgroundColor: "#D9FF43", marginBottom: 10 },
  footerText: { color: "#7C8770", fontSize: 7, fontWeight: "900", letterSpacing: 2 },
  footerVersion: { color: "#47513D", fontSize: 7, fontWeight: "900", letterSpacing: 2, marginTop: 5 },
});
