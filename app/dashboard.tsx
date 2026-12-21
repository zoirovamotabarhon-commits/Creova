import { router } from "expo-router";
import {
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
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

const FEATURE_META: Record<string, { color: string; symbol: string; title: string; hint: string }> = {
  "AI Chat": { color: "#A9B8FF", symbol: "✧", title: "NEBULA / 01", hint: "Aqlli suhbat olami" },
  "AI Image": { color: "#FFB18C", symbol: "◈", title: "ORION / 02", hint: "Tasavvurni tasvirga aylantir" },
  "AI Video": { color: "#83E9E1", symbol: "▷", title: "PULSAR / 03", hint: "G‘oyalarga harakat ber" },
  "AI Music": { color: "#F4D18B", symbol: "♫", title: "LYRA / 04", hint: "O‘z musiqiy olamingni yarat" },
  "AI Voice": { color: "#9ED5FF", symbol: "〰", title: "ECHO / 05", hint: "Ovoz bilan jonlantir" },
  "AI Code": { color: "#C7F18E", symbol: "⌘", title: "QUANTUM / 06", hint: "Kelajak texnologiyasini qur" },
  "AI Vision": { color: "#E9A9FF", symbol: "◎", title: "LUMEN / 07", hint: "Tasvirlar sirini och" },
  "Kontent Studio": { color: "#FFC28D", symbol: "✦", title: "COSMOS / 08", hint: "Kontent koinotingni boshqar" },
};

const STARS = [
  [4, 7, 2], [13, 13, 1], [22, 5, 2], [31, 17, 1], [42, 8, 2], [53, 14, 1],
  [65, 5, 2], [77, 12, 1], [89, 7, 2], [96, 22, 1], [7, 29, 1], [17, 36, 2],
  [29, 27, 1], [39, 39, 2], [51, 30, 1], [63, 40, 2], [74, 31, 1], [86, 38, 2],
  [94, 47, 1], [5, 53, 2], [15, 62, 1], [27, 51, 2], [37, 67, 1], [48, 57, 2],
  [60, 69, 1], [72, 57, 2], [83, 67, 1], [93, 59, 2], [9, 78, 1], [21, 87, 2],
  [34, 77, 1], [46, 91, 2], [58, 81, 1], [69, 92, 2], [81, 79, 1], [92, 89, 2],
] as const;

function Star({ x, y, size }: { x: number; y: number; size: number }) {
  const shimmer = useSharedValue(0.2);
  React.useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1100 + ((x * 17 + y * 11) % 1900), easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [shimmer, x, y]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.18 + shimmer.value * 0.82,
    transform: [{ scale: 0.65 + shimmer.value * 0.75 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.star, { left: `${x}%`, top: `${y}%`, width: size, height: size }, style]}
    />
  );
}

function GalaxyScene({ width }: { width: number }) {
  const spin = useSharedValue(0);
  const counterSpin = useSharedValue(0);
  React.useEffect(() => {
    spin.value = withRepeat(withTiming(360, { duration: 62000, easing: Easing.linear }), -1, false);
    counterSpin.value = withRepeat(withTiming(-360, { duration: 88000, easing: Easing.linear }), -1, false);
  }, [spin, counterSpin]);
  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const counterStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${counterSpin.value}deg` }] }));
  const size = Math.min(width - 24, 370);
  return (
    <View style={[styles.galaxyStage, { width: size, height: size }]}>
      <View style={styles.galaxyGlow} />
      <Animated.View style={[styles.galaxyOrbit, styles.orbitOne, spinStyle]}>
        <View style={styles.orbitPlanetA} />
        <View style={styles.orbitSparkA} />
      </Animated.View>
      <Animated.View style={[styles.galaxyOrbit, styles.orbitTwo, counterStyle]}>
        <View style={styles.orbitPlanetB} />
        <View style={styles.orbitSparkB} />
      </Animated.View>
      <Animated.View style={[styles.galaxyOrbit, styles.orbitThree, spinStyle]}>
        <View style={styles.orbitPlanetC} />
      </Animated.View>
      <View style={styles.galaxyCoreHalo} />
      <View style={styles.galaxyCore}>
        <View style={styles.coreLight} />
        <View style={styles.coreShadow} />
      </View>
      <View style={styles.galaxyDustOne} />
      <View style={styles.galaxyDustTwo} />
      <View style={styles.galaxyDustThree} />
      <View style={styles.galaxyCaption}>
        <Text style={styles.galaxyCaptionTop}>MILKY WAY • CREOVA</Text>
        <Text style={styles.galaxyCaptionBottom}>A UNIVERSE OF IDEAS</Text>
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const { width } = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });
  const nebulaParallax = useAnimatedStyle(() => ({
    transform: [{ translateY: scrollY.value * 0.16 }],
  }));

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor="#030611" />
      <Animated.View pointerEvents="none" style={[styles.nebulaBackdrop, nebulaParallax]}>
        <View style={styles.nebulaBlue} />
        <View style={styles.nebulaPurple} />
        <View style={styles.nebulaTeal} />
      </Animated.View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {STARS.map(([x, y, size], index) => (
          <Star key={index} x={x} y={y} size={size} />
        ))}
      </View>
      <Animated.ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <View style={styles.header}>
          <View style={styles.brandLockup}>
            <View style={styles.brandGlyph}><Text style={styles.brandGlyphText}>✦</Text></View>
            <View>
              <Text style={styles.brand}>CREOVA</Text>
              <Text style={styles.brandSub}>EXPLORE THE IMPOSSIBLE</Text>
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

        <View style={styles.heroIntro}>
          <View style={styles.livePill}><View style={styles.liveDot} /><Text style={styles.liveText}>GALAKTIKA FAOL</Text></View>
          <Text style={styles.heroEyebrow}>CHEKSIZLIKKA XUSH KELIBSIZ</Text>
          <Text style={styles.heroTitle}>FIKRINGIZ —{ "\n" }YANGI OLAM.</Text>
          <Text style={styles.heroDescription}>Har bir g‘oya — yangi galaktika. Uni CREOVA bilan kashf eting.</Text>
        </View>

        <GalaxyScene width={width} />

        <View style={styles.exploreRow}>
          <View>
            <Text style={styles.sectionEyebrow}>KOINOT XARITASI</Text>
            <Text style={styles.sectionTitle}>Qaysi olamga sayohat?</Text>
          </View>
          <View style={styles.coordinates}>
            <Text style={styles.coordinatesTop}>COORD</Text>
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
                <Text style={styles.featureTitle}>{feature.title}</Text>
                <Text style={styles.featureHint}>{meta.hint}</Text>
                <View style={[styles.featureOrbit, { borderColor: meta.color + "55" }]} />
                <Text style={[styles.featureArrow, { color: meta.color }]}>↗</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.accountPanel}>
          <Text style={styles.accountEyebrow}>YOUR SPACECRAFT</Text>
          <Text style={styles.accountTitle}>Sayohatingizni davom ettiring.</Text>
          <View style={styles.accountActions}>
            <Pressable style={styles.accountAction} onPress={() => router.push("/profile")}>
              <Text style={styles.accountActionIcon}>◉</Text>
              <Text style={styles.accountActionText}>Profil</Text>
              <Text style={styles.accountArrow}>↗</Text>
            </Pressable>
            <Pressable style={[styles.accountAction, styles.coinAction]} onPress={() => router.push("/coin-shop")}>
              <Text style={styles.accountActionIcon}>✦</Text>
              <Text style={styles.accountActionText}>Coin do‘koni</Text>
              <Text style={styles.accountArrow}>↗</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.footer}>
          <Text style={styles.footerStar}>✧</Text>
          <Text style={styles.footerText}>THE UNIVERSE IS YOURS TO CREATE</Text>
          <Text style={styles.footerBrand}>CREOVA®</Text>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

import React from "react";

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#030611" },
  content: { paddingHorizontal: 17, paddingTop: 16, paddingBottom: 44 },
  nebulaBackdrop: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  nebulaBlue: { position: "absolute", width: 310, height: 420, borderRadius: 210, backgroundColor: "#102A69", opacity: 0.35, top: 100, left: -150, transform: [{ rotate: "32deg" }] },
  nebulaPurple: { position: "absolute", width: 280, height: 390, borderRadius: 180, backgroundColor: "#54266F", opacity: 0.24, top: 450, right: -150, transform: [{ rotate: "-35deg" }] },
  nebulaTeal: { position: "absolute", width: 250, height: 330, borderRadius: 170, backgroundColor: "#0A5964", opacity: 0.2, top: 950, left: -120 },
  star: { position: "absolute", borderRadius: 10, backgroundColor: "#EAF5FF", shadowColor: "#A9D8FF", shadowOpacity: 0.95, shadowRadius: 5, elevation: 3 },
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
  galaxyStage: { alignSelf: "center", alignItems: "center", justifyContent: "center", marginTop: 5, marginBottom: 5 },
  galaxyGlow: { position: "absolute", width: "88%", height: "88%", borderRadius: 300, backgroundColor: "#143A70", opacity: 0.23 },
  galaxyOrbit: { position: "absolute", borderWidth: 1, borderRadius: 500, alignItems: "center", justifyContent: "flex-start" },
  orbitOne: { width: "94%", height: "37%", borderColor: "#8BBEFF55", transform: [{ rotate: "-25deg" }] },
  orbitTwo: { width: "84%", height: "57%", borderColor: "#D5A9FF55", transform: [{ rotate: "38deg" }] },
  orbitThree: { width: "73%", height: "75%", borderColor: "#62E8E455", transform: [{ rotate: "-62deg" }] },
  orbitPlanetA: { position: "absolute", top: -7, left: "22%", width: 14, height: 14, borderRadius: 8, backgroundColor: "#C3E6FF", borderWidth: 2, borderColor: "#5E9FD7", shadowColor: "#7CCBFF", shadowOpacity: 1, shadowRadius: 13, elevation: 8 },
  orbitPlanetB: { position: "absolute", top: "49%", right: -6, width: 11, height: 11, borderRadius: 6, backgroundColor: "#F3C9FF", shadowColor: "#D99BFF", shadowOpacity: 1, shadowRadius: 12, elevation: 7 },
  orbitPlanetC: { position: "absolute", bottom: -6, left: "34%", width: 9, height: 9, borderRadius: 5, backgroundColor: "#8BFFE7", shadowColor: "#7BFFE7", shadowOpacity: 1, shadowRadius: 10, elevation: 6 },
  orbitSparkA: { position: "absolute", top: "18%", right: "12%", width: 4, height: 4, borderRadius: 3, backgroundColor: "#FFFFFF" },
  orbitSparkB: { position: "absolute", bottom: "12%", left: "18%", width: 3, height: 3, borderRadius: 2, backgroundColor: "#FFFFFF" },
  galaxyCoreHalo: { position: "absolute", width: "49%", height: "49%", borderRadius: 200, backgroundColor: "#5C8FE0", opacity: 0.12 },
  galaxyCore: { width: "34%", height: "34%", borderRadius: 200, overflow: "hidden", borderWidth: 1, borderColor: "#B4D9FF", backgroundColor: "#172B58", shadowColor: "#6BB9FF", shadowOpacity: 0.9, shadowRadius: 32, elevation: 20 },
  coreLight: { position: "absolute", width: "95%", height: "42%", top: "7%", left: "1%", borderRadius: 100, backgroundColor: "#8EC9FF", opacity: 0.75, transform: [{ rotate: "-32deg" }] },
  coreShadow: { position: "absolute", width: "120%", height: "62%", bottom: "-15%", left: "-8%", borderRadius: 100, backgroundColor: "#050A1A", opacity: 0.82 },
  galaxyDustOne: { position: "absolute", width: 5, height: 5, borderRadius: 4, backgroundColor: "#F5C8FF", top: "19%", left: "18%", shadowColor: "#F5C8FF", shadowOpacity: 1, shadowRadius: 9 },
  galaxyDustTwo: { position: "absolute", width: 4, height: 4, borderRadius: 3, backgroundColor: "#B2F5FF", bottom: "18%", right: "16%", shadowColor: "#B2F5FF", shadowOpacity: 1, shadowRadius: 9 },
  galaxyDustThree: { position: "absolute", width: 3, height: 3, borderRadius: 2, backgroundColor: "#FFFFFF", top: "32%", right: "21%" },
  galaxyCaption: { position: "absolute", bottom: 8, alignItems: "center" },
  galaxyCaptionTop: { color: "#A8C7EA", fontSize: 7, fontWeight: "900", letterSpacing: 2.1 },
  galaxyCaptionBottom: { color: "#526D91", fontSize: 6, fontWeight: "800", letterSpacing: 1.6, marginTop: 3 },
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
