import type { SupportedLanguageCode } from "./languages";

// Country calling codes are used only to suggest a language; they do not prove
// a person's nationality or preferred language. Users can always override it.
const CALLING_CODE_LANGUAGE: Record<string, SupportedLanguageCode> = {
  "998": "uz", "7": "ru", "90": "tr", "7": "ru",
  "992": "tg", "996": "ky", "994": "az", "995": "ka", "374": "hy",
  "49": "de", "34": "es", "33": "fr", "39": "it", "351": "pt",
  "31": "nl", "46": "sv", "47": "no", "45": "da", "358": "fi",
  "48": "pl", "420": "cs", "421": "sk", "386": "sl", "36": "hu",
  "40": "ro", "359": "bg", "380": "uk", "30": "el", "385": "hr",
  "381": "sr", "370": "lt", "371": "lv", "372": "et",
  "86": "zh", "81": "ja", "82": "ko", "91": "hi", "880": "bn",
  "62": "id", "60": "ms", "66": "th", "84": "vi", "254": "sw",
  "966": "ar", "971": "ar", "20": "ar", "98": "fa", "972": "he",
  "92": "ur", "1": "en", "44": "en", "61": "en", "64": "en",
  "353": "en", "27": "en", "52": "es", "55": "pt", "380": "uk",
};

export function getLanguageForPhone(phone: string): SupportedLanguageCode | null {
  const digits = phone.replace(/[^0-9]/g, "");
  if (!digits) return null;
  const callingCodes = Object.keys(CALLING_CODE_LANGUAGE).sort((a, b) => b.length - a.length);
  const code = callingCodes.find((candidate) => digits.startsWith(candidate));
  return code ? CALLING_CODE_LANGUAGE[code] : null;
}
