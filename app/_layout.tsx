import {
  Stack,
  usePathname,
  useRouter,
} from "expo-router";

import {
  useEffect,
  useState,
} from "react";

import {
  ActivityIndicator,
  AppState,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  AuthProvider,
  useAuthContext,
} from "../providers/AuthProvider";

import {
  ThemeProvider,
} from "../hooks/useTheme";

import * as Linking from "expo-linking";
import { getGenerationHistory } from "../services/history";
import { supabase } from "../services/supabase";

import {
  initializeI18n,
} from "../i18n";

function AppNavigator() {
  const router =
    useRouter();

  const pathname =
    usePathname();

  const {
    isAuthenticated,
    loading,
    user,
  } =
    useAuthContext();

  const [
    i18nReady,
    setI18nReady,
  ] =
    useState(false);

  useEffect(() => {
    let mounted = true;

    // Wait for Supabase auth hydration before choosing the app language.
    // The signed-in profile is authoritative across devices/reinstalls;
    // AsyncStorage remains the local fallback for signed-out screens.
    if (loading) return;

    void (async () => {
      try {
        // Read the latest account metadata instead of relying only on a
        // possibly stale cached session. The selected account language must
        // win over the device locale and any old local AsyncStorage value.
        let preferredLanguage =
          user?.user_metadata?.preferred_language;

        try {
          const { data: { user: freshUser }, error: userError } =
            await supabase.auth.getUser();
          if (userError) {
            console.warn("CREOVA: could not refresh profile language:", userError.message);
          } else {
            preferredLanguage =
              freshUser?.user_metadata?.preferred_language ??
              preferredLanguage;
          }
        } catch (error) {
          // Keep startup working offline with the cached session preference.
          console.warn("CREOVA: profile refresh unavailable; using cached language.", error);
        }

        await initializeI18n(
          typeof preferredLanguage === "string"
            ? preferredLanguage
            : null,
        );
      } catch (error) {
        console.error("CREOVA i18n initialization failed:", error);
      } finally {
        if (mounted) setI18nReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [loading, user?.id, user?.user_metadata?.preferred_language]);

  useEffect(() => {
    if (loading || !i18nReady || !isAuthenticated || !user?.id) return;

    let active = true;
    const reconcileInterruptedGenerations = () => {
      void getGenerationHistory({ limit: 100 }).then((result) => {
        if (active && !result.success) {
          console.warn("CREOVA: interrupted generation recovery could not finish:", result.error);
        }
      }).catch((error) => {
        if (active) console.warn("CREOVA: generation recovery check failed:", error);
      });
    };

    // Reconcile stale paid generations after sign-in/startup and whenever the
    // app returns to the foreground. This touches generation_history and the
    // coin ledger only; Chat message tables remain untouched.
    reconcileInterruptedGenerations();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") reconcileInterruptedGenerations();
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [loading, i18nReady, isAuthenticated, user?.id]);

  useEffect(() => {
    const handleAuthUrl = async (url: string | null) => {
      if (!url || !url.startsWith("creova://auth/callback")) return;
      try {
        const parsed = Linking.parse(url);
        const code = parsed.queryParams?.code;
        if (typeof code === "string") {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) console.warn("CREOVA Google OAuth callback failed:", error.message);
        }
      } catch (error) {
        console.warn("CREOVA OAuth callback could not be processed:", error);
      }
    };
    const subscription = Linking.addEventListener("url", ({ url }) => { void handleAuthUrl(url); });
    void Linking.getInitialURL().then(handleAuthUrl);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (
      loading ||
      !i18nReady
    ) {
      return;
    }

    const isAuthRoute =
      pathname === "/login" ||
      pathname === "/register" ||
      pathname ===
        "/forgot-password" ||
      pathname ===
        "/reset-password" ||
      pathname ===
        "/auth/callback" ||
      pathname ===
        "/choose-language";

    if (
      isAuthenticated &&
      !user?.user_metadata?.preferred_language &&
      pathname !== "/choose-language"
    ) {
      router.replace("/choose-language");
      return;
    }

    if (
      isAuthenticated &&
      user?.user_metadata?.preferred_language &&
      pathname === "/choose-language"
    ) {
      router.replace("/dashboard");
      return;
    }

    if (
      !isAuthenticated &&
      !isAuthRoute
    ) {
      router.replace(
        "/login",
      );

      return;
    }

    if (isAuthenticated && pathname === "/") {
      router.replace("/dashboard");
      return;
    }

    if (
      isAuthenticated &&
      isAuthRoute &&
      pathname !==
        "/reset-password" &&
      pathname !==
        "/choose-language"
    ) {
      router.replace(
        "/dashboard",
      );
    }
  }, [
    i18nReady,
    isAuthenticated,
    loading,
    user,
    pathname,
    router,
  ]);

  if (
    loading ||
    !i18nReady
  ) {
    return (
      <View
        style={
          styles.loadingContainer
        }
      >
        <ActivityIndicator
          size="large"
        />

        <Text
          style={
            styles.loadingText
          }
        >
          CREOVA
        </Text>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen
        name="index"
      />

      <Stack.Screen
        name="login"
      />

      <Stack.Screen
        name="register"
      />

      <Stack.Screen
        name="forgot-password"
      />

      <Stack.Screen
        name="reset-password"
      />

      <Stack.Screen
        name="auth/callback"
      />

      <Stack.Screen
        name="choose-language"
      />

      <Stack.Screen
        name="dashboard"
      />

      <Stack.Screen
        name="profile"
      />

      <Stack.Screen
        name="settings"
      />

      <Stack.Screen
        name="integrations"
      />

      <Stack.Screen
        name="coin-shop"
      />

      <Stack.Screen
        name="ai-chat"
      />

      <Stack.Screen
        name="ai-code"
      />

      <Stack.Screen
        name="ai-image"
      />

      <Stack.Screen
        name="ai-video"
      />

      <Stack.Screen
        name="ai-music"
      />

      <Stack.Screen
        name="ai-voice"
      />

      <Stack.Screen
        name="ai-vision"
      />

      <Stack.Screen
        name="code-studio"
      />

      <Stack.Screen
        name="vision-studio"
      />

      <Stack.Screen
        name="general-assistant"
      />

      <Stack.Screen
        name="content-studio"
      />

    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles =
  StyleSheet.create({
    loadingContainer: {
      flex: 1,
      alignItems:
        "center",
      justifyContent:
        "center",
      backgroundColor:
        "#0D0D0D",
    },

    loadingText: {
      marginTop: 12,
      color: "#FFFFFF",
      fontSize: 16,
      fontWeight: "700",
    },
  });
