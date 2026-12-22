import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

export default function AuthCallbackScreen() {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#8AB4FF" />
      <Text style={styles.brand}>CREOVA</Text>
      <Text style={styles.message}>Google hisobingiz tekshirilmoqda…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#080F20", padding: 24 },
  brand: { color: "#FFFFFF", fontSize: 20, fontWeight: "900", letterSpacing: 4, marginTop: 18 },
  message: { color: "#9BAAC4", fontSize: 14, marginTop: 12, textAlign: "center" },
});
