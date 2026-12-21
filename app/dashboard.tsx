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

const FEATURE_ROUTES: Record<
  string,
  "/ai-chat" |
    "/ai-image" |
    "/ai-video" |
    "/ai-music" |
    "/ai-voice" |
    "/ai-code" |
    "/ai-vision" |
    "/content-studio"
> = {
  "AI Chat": "/ai-chat",
  "AI Image": "/ai-image",
  "AI Video": "/ai-video",
  "AI Music": "/ai-music",
  "AI Voice": "/ai-voice",
  "AI Code": "/ai-code",
  "AI Vision": "/ai-vision",
  "Kontent Studio": "/content-studio",
};

const FEATURE_COLORS: Record<string, string> = {
  "AI Chat": "#8B7CFF",
  "AI Image": "#F17BCB",
  "AI Video": "#53C7F2",
  "AI Music": "#B48CFF",
  "AI Voice": "#6DE0C2",
  "AI Code": "#73A7FF",
  "AI Vision": "#F5B86B",
  "Kontent Studio": "#FF8F8F",
};

export default function DashboardScreen() {
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor="#070B1A" />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View>
            <Text style={styles.eyebrow}>YOUR CREATIVE UNIVERSE</Text>
            <Text style={styles.brand}>CREOVA<Text style={styles.brandDot}>.</Text></Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sozlamalar"
            style={styles.settingsButton}
            onPress={() => router.push("/settings")}
          >
            <Text style={styles.settingsIcon}>⚙</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={[styles.orbit, styles.orbitOne]} />
          <View pointerEvents="none" style={[styles.orbit, styles.orbitTwo]} />
          <View pointerEvents="none" style={[styles.orbit, styles.orbitThree]} />
          <View pointerEvents="none" style={styles.planetHalo} />
          <View pointerEvents="none" style={styles.planet}>
            <View style={styles.planetHighlight} />
            <View style={styles.planetCore} />
          </View>
          <View pointerEvents="none" style={[styles.star, styles.starOne]} />
          <View pointerEvents="none" style={[styles.star, styles.starTwo]} />
          <View pointerEvents="none" style={[styles.star, styles.starThree]} />
          <View style={styles.heroCopy}>
            <Text style={styles.heroKicker}>BIR G‘OYA. CHEKSIZ IMKONIYAT.</Text>
            <Text style={styles.heroTitle}>Kelajakni{"\n"}yarating.</Text>
            <Text style={styles.heroDescription}>
              Tasavvuringizni CREOVA bilan haqiqatga aylantiring.
            </Text>
            <View style={styles.heroPill}>
              <View style={styles.liveDot} />
              <Text style={styles.heroPillText}>AI IJODIY PLATFORMASI</Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Ijod olamiga xush kelibsiz</Text>
            <Text style={styles.sectionSubtitle}>Nimani yaratmoqchisiz?</Text>
          </View>
          <View style={styles.sectionMark}><Text style={styles.sectionMarkText}>08</Text></View>
        </View>

        <View style={styles.grid}>
          {FEATURES.map((feature) => {
            const route = FEATURE_ROUTES[feature.title];
            if (!route) return null;
            const accent = FEATURE_COLORS[feature.title] ?? "#8B7CFF";
            return (
              <Pressable
                key={feature.title}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.card,
                  pressed && styles.cardPressed,
                ]}
                onPress={() => router.push(route)}
              >
                <View style={[styles.cardIconWrap, { borderColor: accent + "55", backgroundColor: accent + "18" }]}>
                  <Text style={styles.cardIcon}>{feature.icon}</Text>
                </View>
                <Text style={styles.cardTitle}>{feature.title}</Text>
                <Text style={styles.cardDescription}>{getDescription(feature.title)}</Text>
                <View style={[styles.cardArrow, { backgroundColor: accent + "20" }]}>
                  <Text style={[styles.cardArrowText, { color: accent }]}>↗</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.bottomActions}>
          <Pressable style={styles.actionButton} onPress={() => router.push("/profile")}>
            <Text style={styles.actionIcon}>◉</Text>
            <Text style={styles.actionText}>Profil</Text>
          </Pressable>
          <Pressable style={styles.coinButton} onPress={() => router.push("/coin-shop")}>
            <Text style={styles.coinIcon}>✦</Text>
            <Text style={styles.coinText}>Coin do‘koni</Text>
          </Pressable>
        </View>
        <Text style={styles.footer}>MADE TO IMAGINE · POWERED BY CREOVA</Text>
      </ScrollView>
    </View>
  );
}

function getDescription(title: string): string {
  switch (title) {
    case "AI Chat": return "G‘oyalar va savollarga aqlli suhbatdosh";
    case "AI Image": return "Tasavvuringizdagi tasvirlarni yarating";
    case "AI Video": return "G‘oyalaringizni videoga aylantiring";
    case "AI Music": return "O‘z musiqangiz va ohangingizni yarating";
    case "AI Voice": return "Matnga jonli ovoz bering";
    case "AI Code": return "Kod yozing, tekshiring va yaxshilang";
    case "AI Vision": return "Rasm va tasvirlarni tahlil qiling";
    case "Kontent Studio": return "Kontent g‘oyalari va ssenariylar";
    default: return "CREOVA AI imkoniyatini kashf eting";
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#070B1A" },
  container: { flex: 1, backgroundColor: "#070B1A" },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 34 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  eyebrow: { color: "#8290B8", fontSize: 9, fontWeight: "800", letterSpacing: 2.4 },
  brand: { color: "#F7F8FF", fontSize: 27, fontWeight: "900", letterSpacing: 3.4, marginTop: 3 },
  brandDot: { color: "#8C7BFF" },
  settingsButton: {
    width: 44, height: 44, borderRadius: 15, alignItems: "center",
    justifyContent: "center", backgroundColor: "#141B35",
    borderWidth: 1, borderColor: "#29345A",
  },
  settingsIcon: { color: "#DCE3FF", fontSize: 21 },
  hero: {
    height: 300, borderRadius: 28, overflow: "hidden",
    backgroundColor: "#111A3B", borderWidth: 1, borderColor: "#354071",
    marginBottom: 30,
  },
  heroGlow: {
    position: "absolute", width: 260, height: 260, borderRadius: 130,
    right: -25, top: 8, backgroundColor: "#343C91", opacity: 0.55,
  },
  orbit: {
    position: "absolute", borderWidth: 1, borderColor: "#A7A5FF55",
    borderRadius: 200, right: -45, top: 28,
  },
  orbitOne: { width: 260, height: 120, transform: [{ rotate: "-28deg" }] },
  orbitTwo: { width: 290, height: 150, top: 42, right: -54, transform: [{ rotate: "35deg" }] },
  orbitThree: { width: 215, height: 215, top: 13, right: -5, borderColor: "#72D8F544" },
  planetHalo: {
    position: "absolute", width: 150, height: 150, borderRadius: 75,
    right: 18, top: 48, backgroundColor: "#7568FF", opacity: 0.17,
  },
  planet: {
    position: "absolute", width: 112, height: 112, borderRadius: 56,
    right: 37, top: 67, overflow: "hidden",
    backgroundColor: "#6679D9", borderWidth: 1, borderColor: "#B8C4FF99",
    shadowColor: "#8D82FF", shadowOpacity: 0.8, shadowRadius: 28, elevation: 12,
  },
  planetHighlight: {
    position: "absolute", width: 105, height: 54, borderRadius: 60,
    top: 4, left: 10, backgroundColor: "#B8C8FF", opacity: 0.42,
    transform: [{ rotate: "-25deg" }],
  },
  planetCore: {
    position: "absolute", width: 125, height: 60, borderRadius: 60,
    bottom: -20, left: -8, backgroundColor: "#242E70", opacity: 0.8,
  },
  star: { position: "absolute", width: 4, height: 4, borderRadius: 2, backgroundColor: "#D9E8FF" },
  starOne: { right: 178, top: 55 },
  starTwo: { right: 22, top: 205, width: 3, height: 3 },
  starThree: { right: 142, top: 220, width: 5, height: 5 },
  heroCopy: { position: "absolute", left: 22, right: 18, bottom: 22 },
  heroKicker: { color: "#AFAAFF", fontSize: 9, fontWeight: "800", letterSpacing: 1.5, marginBottom: 8 },
  heroTitle: { color: "#FFFFFF", fontSize: 34, lineHeight: 37, fontWeight: "900", letterSpacing: -0.8 },
  heroDescription: { color: "#C0C9E8", fontSize: 12, lineHeight: 18, marginTop: 8, maxWidth: 230 },
  heroPill: {
    flexDirection: "row", alignItems: "center", alignSelf: "flex-start",
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20,
    backgroundColor: "#FFFFFF12", borderWidth: 1, borderColor: "#FFFFFF25", marginTop: 12,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#71E7D0", marginRight: 7 },
  heroPillText: { color: "#E5E9FF", fontSize: 8, fontWeight: "800", letterSpacing: 1.2 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 15 },
  sectionTitle: { color: "#F5F6FF", fontSize: 18, fontWeight: "800" },
  sectionSubtitle: { color: "#8290B8", fontSize: 12, marginTop: 4 },
  sectionMark: { width: 35, height: 35, borderRadius: 12, backgroundColor: "#171F40", alignItems: "center", justifyContent: "center" },
  sectionMarkText: { color: "#AFAAFF", fontSize: 11, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  card: {
    width: "48.2%", minHeight: 156, borderRadius: 19, padding: 14,
    backgroundColor: "#111A31", borderWidth: 1, borderColor: "#263254",
  },
  cardPressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  cardIconWrap: {
    width: 40, height: 40, borderRadius: 13, alignItems: "center",
    justifyContent: "center", borderWidth: 1, marginBottom: 12,
  },
  cardIcon: { fontSize: 19 },
  cardTitle: { color: "#F5F7FF", fontSize: 14, fontWeight: "800" },
  cardDescription: { color: "#8F9BBB", fontSize: 10, lineHeight: 15, marginTop: 5, paddingRight: 4 },
  cardArrow: { position: "absolute", right: 11, top: 11, width: 22, height: 22, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  cardArrowText: { fontSize: 13, fontWeight: "800" },
  bottomActions: { flexDirection: "row", gap: 10, marginTop: 20 },
  actionButton: {
    flex: 1, minHeight: 48, borderRadius: 14, flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: "#141D39", borderWidth: 1, borderColor: "#2A365D",
  },
  actionIcon: { color: "#B5AAFF", fontSize: 17 },
  actionText: { color: "#E8EBFF", fontSize: 12, fontWeight: "700" },
  coinButton: {
    flex: 1, minHeight: 48, borderRadius: 14, flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: "#29224B", borderWidth: 1, borderColor: "#51458A",
  },
  coinIcon: { color: "#F2CB7A", fontSize: 17 },
  coinText: { color: "#F5E7C5", fontSize: 12, fontWeight: "700" },
  footer: { textAlign: "center", color: "#566384", fontSize: 8, letterSpacing: 1.5, fontWeight: "700", marginTop: 24 },
});
