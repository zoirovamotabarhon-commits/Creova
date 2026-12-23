import React, {
  useEffect,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";

import {
  getProfile,
  updateProfile,
} from "../services/profile";
import { useWallet } from "../hooks/useWallet";
import { useTranslation } from "react-i18next";

export default function ProfileScreen() {
  const { t } = useTranslation();
  const [name, setName] =
    useState("");

  const [email, setEmail] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const { balance, loading: walletLoading, refresh: refreshWallet } = useWallet();

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshWallet();
    });
    return () => subscription.remove();
  }, [refreshWallet]);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const result =
          await getProfile();

        if (!active) {
          return;
        }

        if (!result.success) {
          Alert.alert(
            "Error",
            result.error ??
              "Failed to load profile."
          );
          return;
        }

        if (!result.data) {
          setName("");
          setEmail("");
          return;
        }

        setName(
          result.data.name ?? ""
        );

        setEmail(
          result.data.email ?? ""
        );
      } catch (error) {
        if (!active) {
          return;
        }

        console.error(
          "Profile load error:",
          error
        );

        Alert.alert(
          "Error",
          error instanceof Error
            ? error.message
            : "Failed to load profile."
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      active = false;
    };
  }, []);

  const saveProfile =
    async () => {
      const cleanName =
        name.trim();

      if (!cleanName) {
        Alert.alert(
          "Error",
          "Name is required."
        );
        return;
      }

      if (saving) {
        return;
      }

      setSaving(true);

      try {
        const result =
          await updateProfile({
            name: cleanName,
          });

        if (!result.success) {
          Alert.alert(
            "Error",
            result.error ??
              "Failed to update profile."
          );
          return;
        }

        if (result.data) {
          setName(
            result.data.name ?? ""
          );

          setEmail(
            result.data.email ?? ""
          );
        }

        Alert.alert(
          "Success",
          "Profile updated successfully."
        );
      } catch (error) {
        console.error(
          "Profile update error:",
          error
        );

        Alert.alert(
          "Error",
          error instanceof Error
            ? error.message
            : "Failed to update profile."
        );
      } finally {
        setSaving(false);
      }
    };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator
          size="large"
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={
        styles.container
      }
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={styles.walletCard}>
          <Text style={styles.walletTitle}>{t("profileUi.walletTitle", "CREOVA coin wallet")}</Text>
          <Text style={styles.walletBalance}>{walletLoading ? "…" : balance.toLocaleString()} coin</Text>
          <Text style={styles.walletDescription}>{t("profileUi.walletDescription", "Manage your coin balance for CREOVA services.")}</Text>
          <TouchableOpacity
            style={styles.walletButton}
            onPress={() => router.push("/coin-shop")}
            disabled={walletLoading}
          >
            <Text style={styles.buttonText}>{t("profileUi.buyCoins", "Buy coins")}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.refreshButton} onPress={() => { void refreshWallet(); }} disabled={walletLoading}>
            <Text style={styles.refreshText}>{t("profileUi.refreshBalance", "Refresh balance")}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>
          {t("profile.title", "Profile")}
        </Text>

        <Text style={styles.label}>
          {t("profile.nameLabel", "Name")}
        </Text>

        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t("profile.namePlaceholder", "Enter your name")}
          autoCapitalize="words"
          autoCorrect={false}
          style={styles.input}
          editable={!saving}
        />

        <Text style={styles.label}>
          {t("profile.emailLabel", "Email")}
        </Text>

        <TextInput
          value={email}
          editable={false}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          style={[
            styles.input,
            styles.disabledInput,
          ]}
        />

        <TouchableOpacity
          style={[
            styles.button,
            saving &&
              styles.disabledButton,
          ]}
          onPress={() => {
            void saveProfile();
          }}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator
              color="#ffffff"
            />
          ) : (
            <Text
              style={
                styles.buttonText
              }
            >
              {t("profile.saveButton", "Save changes")}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flexGrow: 1,
      padding: 20,
    },

    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
    },

    card: {
      width: "100%",
      maxWidth: 600,
      alignSelf: "center",
    },

    walletCard: {
      backgroundColor: "#111827",
      borderRadius: 14,
      padding: 18,
      marginBottom: 28,
    },
    walletTitle: {
      color: "#9CA3AF",
      fontSize: 14,
      fontWeight: "600",
    },
    walletBalance: {
      color: "#FFFFFF",
      fontSize: 30,
      fontWeight: "800",
      marginTop: 8,
    },
    walletDescription: {
      color: "#D1D5DB",
      fontSize: 13,
      marginTop: 6,
    },
    walletButton: {
      minHeight: 48,
      marginTop: 16,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#2563EB",
    },
    refreshButton: {
      alignSelf: "center",
      padding: 10,
      marginTop: 4,
    },
    refreshText: {
      color: "#93C5FD",
      fontSize: 13,
      fontWeight: "600",
    },
    title: {
      fontSize: 28,
      fontWeight: "700",
      marginBottom: 30,
    },

    label: {
      fontSize: 15,
      fontWeight: "600",
      marginBottom: 8,
      marginTop: 16,
    },

    input: {
      width: "100%",
      minHeight: 48,
      borderWidth: 1,
      borderColor: "#d1d5db",
      borderRadius: 10,
      paddingHorizontal: 14,
      fontSize: 16,
      backgroundColor:
        "#ffffff",
    },

    disabledInput: {
      opacity: 0.65,
    },

    button: {
      minHeight: 48,
      marginTop: 28,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor:
        "#111827",
    },

    disabledButton: {
      opacity: 0.6,
    },

    buttonText: {
      color: "#ffffff",
      fontSize: 16,
      fontWeight: "600",
    },
  });