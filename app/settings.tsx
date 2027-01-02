import {
  useEffect,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import AsyncStorage from
  "@react-native-async-storage/async-storage";

import {
  router,
} from "expo-router";

import {
  STORAGE_KEYS,
} from "../utils/storageKeys";

import {
  useTheme,
} from "../hooks/useTheme";

import {
  logout,
  deleteAccount,
} from "../services/auth";
import { LANGUAGES, getCurrentLanguage, setLanguage, type SupportedLanguageCode } from "../i18n";
import { supabase } from "../services/supabase";
import { useTranslation } from "react-i18next";

const DEFAULT_NOTIFICATIONS =
  true;

export default function SettingsScreen() {
  const { t } = useTranslation();
  const {
    darkMode,
    colors,
    loading: themeLoading,
    setThemeMode,
  } = useTheme();

  const [
    notifications,
    setNotifications,
  ] =
    useState(
      DEFAULT_NOTIFICATIONS,
    );

  const [
    notificationsLoading,
    setNotificationsLoading,
  ] =
    useState(true);

  const [
    logoutLoading,
    setLogoutLoading,
  ] =
    useState(false);

  const [
    deleteLoading,
    setDeleteLoading,
  ] =
    useState(false);

  const [languageModalVisible, setLanguageModalVisible] = useState(false);
  const [languageSearch, setLanguageSearch] = useState("");
  const [currentLanguage, setCurrentLanguage] = useState<SupportedLanguageCode>(getCurrentLanguage());
  const [languageChanging, setLanguageChanging] = useState(false);

  useEffect(() => {
    const loadNotifications =
      async () => {
        try {
          const saved =
            await AsyncStorage.getItem(
              STORAGE_KEYS.NOTIFICATIONS,
            );

          if (
            saved !== null
          ) {
            setNotifications(
              saved ===
                "true",
            );
          }
        } catch {
          Alert.alert(
            "CREOVA",
            "Созламаларни юклашда хато юз берди.",
          );
        } finally {
          setNotificationsLoading(
            false,
          );
        }
      };

    void loadNotifications();
  }, []);

  const filteredLanguages = LANGUAGES.filter((language) =>
    `${language.nativeName} ${language.name} ${language.code}`.toLowerCase().includes(languageSearch.trim().toLowerCase()),
  );

  const chooseLanguage = async (code: SupportedLanguageCode) => {
    if (languageChanging) return;
    setLanguageChanging(true);
    try {
      // Switch and persist locally immediately; profile sync is secondary and
      // must not block language selection during a temporary network/auth issue.
      const changed = await setLanguage(code);
      if (!changed) throw new Error("i18n language change failed");

      setCurrentLanguage(code);
      setLanguageModalVisible(false);
      setLanguageSearch("");

      try {
        const { error: profileError } = await supabase.auth.updateUser({
          data: { preferred_language: code },
        });
        if (profileError) {
          console.warn("CREOVA: language saved on this device; profile sync failed:", profileError.message);
          Alert.alert("CREOVA", "Til ushbu qurilmada saqlandi. Hisob bilan sinxronlash uchun internetni tekshiring.");
        }
      } catch (syncError) {
        console.warn("CREOVA: language saved on this device; profile sync unavailable:", syncError);
        Alert.alert("CREOVA", "Til ushbu qurilmada saqlandi. Hisob bilan sinxronlash vaqtincha ishlamadi.");
      }
    } catch (error) {
      console.error("CREOVA language preference update failed:", error);
      Alert.alert("CREOVA", t("settingsUi.languageFailed", "Could not change language. Please try again."));
    } finally {
      setLanguageChanging(false);
    }
  };

  const handleThemeChange =
    (
      value: boolean,
    ) => {
      void setThemeMode(
        value
          ? "dark"
          : "light",
      );
    };

  const handleNotificationsChange =
    async (
      value: boolean,
    ) => {
      setNotifications(
        value,
      );

      try {
        await AsyncStorage.setItem(
          STORAGE_KEYS.NOTIFICATIONS,
          String(value),
        );
      } catch {
        Alert.alert(
          "CREOVA",
          "Notification созламасини сақлашда хато юз берди.",
        );
      }
    };

  const confirmDeleteAccount = async () => {
    if (deleteLoading) return;
    setDeleteLoading(true);
    try {
      const result = await deleteAccount();
      if (!result.success) {
        Alert.alert("CREOVA", result.message);
        return;
      }
      router.replace("/login");
      Alert.alert("CREOVA", t("settingsUi.accountDeleted", "Your account and associated data have been deleted."));
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      t("settingsUi.deleteConfirmTitle", "Delete your account permanently?"),
      t("settingsUi.deleteConfirmMessage", "Your account, generation history, coin records and saved media will be deleted. This action cannot be undone."),
      [
        { text: t("common.cancel", "Cancel"), style: "cancel" },
        {
          text: t("settingsUi.deleteConfirmAction", "Delete account"),
          style: "destructive",
          onPress: () => { void confirmDeleteAccount(); },
        },
      ],
    );
  };

  const handleLogout =
    async () => {
      if (
        logoutLoading
      ) {
        return;
      }

      setLogoutLoading(
        true,
      );

      try {
        const result =
          await logout();

        if (
          !result.success
        ) {
          Alert.alert(
            "CREOVA",
            result.message,
          );

          return;
        }

        router.replace(
          "/login",
        );
      } catch (
        error
      ) {
        Alert.alert(
          "CREOVA",
          error instanceof
            Error
            ? error.message
            : "Logout vaqtida xatolik yuz berdi.",
        );
      } finally {
        setLogoutLoading(
          false,
        );
      }
    };

  if (
    themeLoading ||
    notificationsLoading
  ) {
    return (
      <View
        style={[
          styles.loading,
          {
            backgroundColor:
              colors.background,
          },
        ]}
      >
        <ActivityIndicator
          size="large"
          color={
            colors.primary
          }
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            colors.background,
        },
      ]}
    >
      <Text
        style={[
          styles.title,
          {
            color:
              colors.text,
          },
        ]}
      >
        {t("settings.title", "Settings")}
      </Text>

      <View
        style={[
          styles.card,
          {
            backgroundColor:
              colors.card,
            borderColor:
              colors.border,
          },
        ]}
      >
        <Pressable style={styles.row} onPress={() => setLanguageModalVisible(true)}>
          <View style={styles.textBlock}>
            <Text style={[styles.label, { color: colors.text }]}>{t("settings.language", "Language")}</Text>
            <Text style={[styles.description, { color: colors.mutedText }]}>
              {LANGUAGES.find((item) => item.code === currentLanguage)?.nativeName ?? currentLanguage} · 48 ta til
            </Text>
          </View>
          <Text style={[styles.languageAction, { color: colors.primary }]}>{t("settingsUi.choose", "Choose") } ›</Text>
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Pressable style={styles.row} onPress={() => router.push("/integrations")}>
          <View style={styles.textBlock}>
            <Text style={[styles.label, { color: colors.text }]}>{t("plugins.title", "Pluginlar va integratsiyalar")}</Text>
            <Text style={[styles.description, { color: colors.mutedText }]}>{t("plugins.subtitleShort", "YouTube, Drive, Canva va AI xizmatlari")}</Text>
          </View>
          <Text style={[styles.languageAction, { color: colors.primary }]}>{t("settingsUi.choose", "Ochish")} ›</Text>
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View
          style={styles.row}
        >
          <View
            style={
              styles.textBlock
            }
          >
            <Text
              style={[
                styles.label,
                {
                  color:
                    colors.text,
                },
              ]}
            >
              {t("settings.theme", "Dark mode")}
            </Text>

            <Text
              style={[
                styles.description,
                {
                  color:
                    colors.mutedText,
                },
              ]}
            >
              {t("settingsUi.darkModeDescription", "Use the dark interface")}
            </Text>
          </View>

          <Switch
            value={
              darkMode
            }
            onValueChange={
              handleThemeChange
            }
            trackColor={{
              false:
                colors.border,
              true:
                colors.primary,
            }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View
          style={[
            styles.divider,
            {
              backgroundColor:
                colors.border,
            },
          ]}
        />

        <View
          style={styles.row}
        >
          <View
            style={
              styles.textBlock
            }
          >
            <Text
              style={[
                styles.label,
                {
                  color:
                    colors.text,
                },
              ]}
            >
              {t("settingsUi.notifications", "Notifications")}
            </Text>

            <Text
              style={[
                styles.description,
                {
                  color:
                    colors.mutedText,
                },
              ]}
            >
              {t("settingsUi.notificationsDescription", "Receive notifications")}
            </Text>
          </View>

          <Switch
            value={
              notifications
            }
            onValueChange={
              handleNotificationsChange
            }
            trackColor={{
              false:
                colors.border,
              true:
                colors.primary,
            }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <Modal
        visible={languageModalVisible}
        animationType="slide"
        onRequestClose={() => setLanguageModalVisible(false)}
      >
        <View style={[styles.languageModal, { backgroundColor: colors.background }]}>
          <View style={styles.languageModalHeader}>
            <Text style={[styles.languageModalTitle, { color: colors.text }]}>{t("languageUi.title", "Choose app language")}</Text>
            {languageChanging ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Pressable onPress={() => setLanguageModalVisible(false)}>
                <Text style={[styles.languageAction, { color: colors.primary }]}>{t("common.cancel", "Close")}</Text>
              </Pressable>
            )}
          </View>
          <TextInput
            value={languageSearch}
            onChangeText={setLanguageSearch}
            placeholder={t("languageUi.search", "Search languages...")}
            placeholderTextColor={colors.mutedText}
            style={[styles.languageSearch, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <FlatList
            data={filteredLanguages}
            keyExtractor={(item) => item.code}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!languageChanging}
            renderItem={({ item }) => (
              <Pressable
                disabled={languageChanging}
                style={[styles.languageOption, { borderBottomColor: colors.border, opacity: languageChanging ? 0.6 : 1 }]}
                onPress={() => { void chooseLanguage(item.code as SupportedLanguageCode); }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.languageNative, { color: colors.text }]}>{item.nativeName}</Text>
                  <Text style={[styles.description, { color: colors.mutedText }]}>{item.name}</Text>
                </View>
                <Text style={[styles.languageAction, { color: colors.primary }]}>{item.code === currentLanguage ? "✓" : ""}</Text>
              </Pressable>
            )}
            ListEmptyComponent={<Text style={[styles.description, { color: colors.mutedText, padding: 20 }]}>{t("languageUi.noResults", "No languages found.")}</Text>}
          />
        </View>
      </Modal>

      <Pressable
        style={styles.privacyButton}
        onPress={() => {
          void Linking.openURL("https://creova-privacy-policy.onrender.com/");
        }}
      >
        <Text style={styles.privacyText}>
          {t("settingsUi.privacyPolicy", "Privacy policy")}
        </Text>
      </Pressable>

      <Pressable
        style={[
          styles.deleteButton,
          deleteLoading && styles.disabledButton,
        ]}
        onPress={handleDeleteAccount}
        disabled={deleteLoading}
      >
        {deleteLoading ? (
          <ActivityIndicator color="#B42318" />
        ) : (
          <Text style={styles.deleteText}>
            {t("settingsUi.deleteAccount", "Delete account permanently")}
          </Text>
        )}
      </Pressable>

      <Pressable
        style={[
          styles.logoutButton,
          {
            borderColor:
              colors.border,
          },
          logoutLoading &&
            styles.disabledButton,
        ]}
        onPress={() => {
          void handleLogout();
        }}
        disabled={
          logoutLoading
        }
      >
        {logoutLoading ? (
          <ActivityIndicator
            color={
              colors.text
            }
          />
        ) : (
          <Text
            style={[
              styles.logoutText,
              {
                color:
                  colors.text,
              },
            ]}
          >
            {t("settingsUi.logout", "Log out")}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      padding: 20,
      paddingTop: 60,
    },

    languageModal: { flex: 1, paddingTop: 54, paddingHorizontal: 20 },
    languageModalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
    languageModalTitle: { fontSize: 22, fontWeight: "800" },
    languageSearch: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, marginBottom: 12 },
    languageOption: { minHeight: 64, flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
    languageNative: { fontSize: 16, fontWeight: "700" },
    languageAction: { fontSize: 14, fontWeight: "700" },

    loading: {
      flex: 1,
      alignItems:
        "center",
      justifyContent:
        "center",
    },

    title: {
      fontSize: 30,
      fontWeight: "800",
      marginBottom: 24,
    },

    card: {
      borderRadius: 16,
      borderWidth: 1,
      paddingHorizontal: 18,
    },

    row: {
      minHeight: 80,
      flexDirection:
        "row",
      alignItems:
        "center",
      justifyContent:
        "space-between",
    },

    textBlock: {
      flex: 1,
      paddingRight: 15,
    },

    label: {
      fontSize: 17,
      fontWeight: "700",
    },

    description: {
      fontSize: 13,
      marginTop: 5,
    },

    divider: {
      height: 1,
    },

    privacyButton: {
      minHeight: 48,
      marginTop: 20,
      alignItems: "center",
      justifyContent: "center",
    },

    privacyText: {
      fontSize: 14,
      fontWeight: "600",
      color: "#2563EB",
      textDecorationLine: "underline",
    },

    deleteButton: {
      minHeight: 52,
      marginTop: 24,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#D92D20",
      alignItems: "center",
      justifyContent: "center",
    },

    deleteText: {
      fontSize: 15,
      fontWeight: "700",
      color: "#B42318",
    },

    logoutButton: {
      minHeight: 52,
      marginTop: 24,
      borderRadius: 12,
      borderWidth: 1,
      alignItems:
        "center",
      justifyContent:
        "center",
    },

    logoutText: {
      fontSize: 16,
      fontWeight: "700",
    },

    disabledButton: {
      opacity: 0.6,
    },
  });
