import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  generateImage,
} from "../services/image";

export default function AIImageScreen() {
  const { t } = useTranslation();
  const [
    prompt,
    setPrompt,
  ] = useState("");

  const [
    imageUrl,
    setImageUrl,
  ] = useState("");

  const [
    loading,
    setLoading,
  ] = useState(false);

  const handleGenerate =
    async () => {
      const cleanPrompt =
        prompt.trim();

      if (!cleanPrompt) {
        Alert.alert(
          "CREOVA",
          t("imageUi.promptRequired", "Enter a description for the image.")
        );
        return;
      }

      if (loading) {
        return;
      }

      setLoading(true);
      setImageUrl("");

      try {
        const result =
          await generateImage(
            cleanPrompt
          );

        if (!result.success) {
          Alert.alert(
            t("imageUi.failedTitle", "Image generation failed"),
            result.error ??
              t("common.error", "Unknown error.")
          );
          return;
        }

        const url =
          result.imageUrl?.trim();

        if (!url) {
          Alert.alert(
            "Rasm yaratilmadi",
            t("imageUi.noUrl", "The server did not return an image URL.")
          );
          return;
        }

        setImageUrl(url);
      } catch (error) {
        console.error(
          "AI image screen error:",
          error
        );

        Alert.alert(
          t("common.error", "Error"),
          error instanceof Error
            ? error.message
            : t("imageUi.unexpected", "An unexpected error occurred while creating the image.")
        );
      } finally {
        setLoading(false);
      }
    };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={
        styles.content
      }
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>
        {t("imageUi.title", "🎨 AI Image")}
      </Text>

      <Text
        style={styles.subtitle}
      >
        {t("imageUi.subtitle", "Create images with CREOVA AI")}
      </Text>

      <TextInput
        style={styles.input}
        placeholder={t("imageUi.placeholder", "For example: futuristic city at sunset")}
        placeholderTextColor="#64748B"
        value={prompt}
        onChangeText={setPrompt}
        multiline
        editable={!loading}
        textAlignVertical="top"
      />

      <Pressable
        style={[
          styles.button,
          loading &&
            styles.buttonDisabled,
        ]}
        onPress={() => {
          void handleGenerate();
        }}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator
            color="#FFFFFF"
          />
        ) : (
          <Text
            style={
              styles.buttonText
            }
          >
            {t("imageUi.generate", "Generate image")}
          </Text>
        )}
      </Pressable>

      {imageUrl ? (
        <View
          style={styles.imageCard}
        >
          <Image
            source={{
              uri: imageUrl,
            }}
            style={styles.image}
            resizeMode="contain"
            onError={() => {
              Alert.alert(
                t("imageUi.imageError", "Image error"),
                t("imageUi.loadFailed", "Could not load the image.")
              );
            }}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0F172A",
  },

  content: {
    flexGrow: 1,
    padding: 20,
    paddingTop: 60,
    paddingBottom: 40,
  },

  title: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
    textAlign: "center",
  },

  subtitle: {
    color: "#94A3B8",
    marginTop: 8,
    marginBottom: 24,
    fontSize: 16,
    textAlign: "center",
  },

  input: {
    minHeight: 110,
    maxHeight: 220,
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 14,
    backgroundColor: "#1E293B",
    color: "#FFFFFF",
    padding: 14,
    fontSize: 16,
  },

  button: {
    height: 52,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },

  imageCard: {
    width: "100%",
    minHeight: 340,
    marginTop: 24,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#1E293B",
  },

  image: {
    width: "100%",
    height: 340,
  },
});
