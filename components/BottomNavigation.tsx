import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";

const ITEMS = [
  { label: "🏠 Home", route: "/dashboard", accessibilityLabel: "Bosh sahifa" },
  { label: "🤖 AI", route: "/ai-chat", accessibilityLabel: "AI Chat" },
  { label: "👤 Profile", route: "/profile", accessibilityLabel: "Profil" },
  { label: "⚙️ Settings", route: "/settings", accessibilityLabel: "Sozlamalar" },
] as const;

export default function BottomNavigation() {
  const router = useRouter();
  return (
    <View style={styles.container}>
      {ITEMS.map((item) => (
        <Pressable key={item.route} style={styles.item}
          onPress={() => router.navigate(item.route)}
          accessibilityRole="button" accessibilityLabel={item.accessibilityLabel} hitSlop={8}>
          <Text style={styles.text}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingHorizontal: 8, paddingVertical: 14, backgroundColor: "#1E293B" },
  item: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  text: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
});
