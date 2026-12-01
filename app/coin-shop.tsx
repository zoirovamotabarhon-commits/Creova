import React, { useState } from "react";
import { ActivityIndicator, Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { supabase } from "../services/supabase";

const PACKAGES = [
  { key: "coins_100", coins: 100, price: "$2.99" },
  { key: "coins_300", coins: 300, price: "$7.99" },
  { key: "coins_700", coins: 700, price: "$16.99" },
  { key: "coins_1500", coins: 1500, price: "$34.99" },
  { key: "coins_3500", coins: 3500, price: "$69.99" },
  { key: "coins_8000", coins: 8000, price: "$149.99" },
  { key: "coins_20000", coins: 20000, price: "$349.99" },
];

export default function CoinShopScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function buy(packageKey: string) {
    if (busy) return;
    setBusy(packageKey);
    try {
      const { data, error } = await supabase.functions.invoke("paddle-checkout", { body: { package_key: packageKey } });
      if (error) throw error;
      if (!data?.checkout_url || typeof data.checkout_url !== "string") throw new Error("Checkout link unavailable.");
      await Linking.openURL(data.checkout_url);
    } catch (error) {
      Alert.alert("Checkout", error instanceof Error ? error.message : "Unable to start payment.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></TouchableOpacity>
        <Text style={styles.title}>CREOVA Coins</Text>
        <Text style={styles.subtitle}>Choose a coin pack. Payment is securely handled by Paddle.</Text>
        {PACKAGES.map((pkg) => (
          <TouchableOpacity key={pkg.key} style={styles.pack} disabled={!!busy} onPress={() => buy(pkg.key)}>
            <View><Text style={styles.coins}>{pkg.coins.toLocaleString()} Coins</Text><Text style={styles.caption}>CREOVA AI balance</Text></View>
            <View style={styles.priceBox}>{busy === pkg.key ? <ActivityIndicator color="#fff" /> : <Text style={styles.price}>{pkg.price}</Text>}</View>
          </TouchableOpacity>
        ))}
        <Text style={styles.note}>Coins are credited after the payment is confirmed by Paddle.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0D0D0D" },
  content: { padding: 20 },
  back: { color: "#A1A1AA", fontSize: 17, marginBottom: 20 },
  title: { color: "#fff", fontSize: 28, fontWeight: "800", marginBottom: 8 },
  subtitle: { color: "#A1A1AA", fontSize: 15, lineHeight: 22, marginBottom: 22 },
  pack: { backgroundColor: "#18181B", borderColor: "#303036", borderWidth: 1, borderRadius: 14, padding: 18, marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  coins: { color: "#fff", fontSize: 18, fontWeight: "700" },
  caption: { color: "#A1A1AA", marginTop: 4 },
  priceBox: { backgroundColor: "#2563EB", paddingVertical: 12, paddingHorizontal: 18, borderRadius: 10, minWidth: 80, alignItems: "center" },
  price: { color: "#fff", fontSize: 17, fontWeight: "800" },
  note: { color: "#71717A", textAlign: "center", marginTop: 12, lineHeight: 20 },
});
