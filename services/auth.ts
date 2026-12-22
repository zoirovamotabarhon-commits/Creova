import * as Linking from "expo-linking";
import { supabase } from "./supabase";

export interface AuthResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

const RESET_PASSWORD_REDIRECT = "creova://reset-password";

export async function login(email: string, password: string): Promise<AuthResponse> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return { success: false, message: "Email manzilini kiriting." };
    if (!password) return { success: false, message: "Parolni kiriting." };
    const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Kirish muvaffaqiyatli.", data };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Kirish amalga oshmadi." };
  }
}

/** Start Google OAuth in the system browser; the app receives the PKCE callback. */
export async function loginWithGoogle(): Promise<AuthResponse> {
  try {
    const redirectTo = Linking.createURL("auth/callback");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });
    if (error) return { success: false, message: error.message };
    if (!data.url) return { success: false, message: "Google kirish havolasi olinmadi." };
    await Linking.openURL(data.url);
    return { success: true, message: "Google orqali kirish davom etmoqda." };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Google orqali kirish amalga oshmadi.",
    };
  }
}

export async function startPhoneVerification(phone: string): Promise<AuthResponse> {
  try {
    const cleanPhone = phone.trim().replace(/[\\s()-]/g, "");
    if (!/^\\+[1-9]\\d{7,14}$/.test(cleanPhone)) {
      return { success: false, message: "Telefon raqamini xalqaro formatda kiriting (+998...)." };
    }
    const { data: current, error: currentError } = await supabase.auth.getUser();
    if (currentError || !current.user) {
      return { success: false, message: "Telefonni tasdiqlash uchun avval hisobga kiring." };
    }
    const { data, error } = await supabase.auth.updateUser({
      phone: cleanPhone,
      data: { ...current.user.user_metadata, phone: cleanPhone },
    });
    if (error) return { success: false, message: error.message };
    if (data.user?.phone_confirmed_at && data.user.phone === cleanPhone) {
      return { success: false, message: "SMS tasdiqlash kodi yuborilmadi. Supabase Auth’da Phone confirmations yoqilganini tekshiring." };
    }
    return { success: true, message: "6 xonali SMS tasdiqlash kodi yuborildi." };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "SMS kodini yuborib bo‘lmadi." };
  }
}

export async function verifyPhoneCode(phone: string, token: string): Promise<AuthResponse> {
  try {
    const cleanPhone = phone.trim().replace(/[\\s()-]/g, "");
    const cleanToken = token.replace(/\\D/g, "");
    if (!/^\\+[1-9]\\d{7,14}$/.test(cleanPhone)) {
      return { success: false, message: "Telefon raqami noto‘g‘ri." };
    }
    if (!/^\\d{6}$/.test(cleanToken)) {
      return { success: false, message: "SMS kodini 6 ta raqam bilan kiriting." };
    }
    const { data, error } = await supabase.auth.verifyOtp({
      phone: cleanPhone,
      token: cleanToken,
      type: "phone_change",
    });
    if (error) return { success: false, message: error.message };
    if (!data.user?.phone_confirmed_at || data.user.phone !== cleanPhone) {
      return { success: false, message: "Telefon raqami tasdiqlanmadi. Kodni tekshiring." };
    }
    return { success: true, message: "Telefon raqami muvaffaqiyatli tasdiqlandi.", data };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "SMS kodini tekshirib bo‘lmadi." };
  }
}

export async function register(name: string, email: string, password: string, phone: string, preferredLanguage: string): Promise<AuthResponse> {
  try {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName) return { success: false, message: "Ism talab qilinadi." };
    if (cleanName.length > 80) return { success: false, message: "Ism juda uzun." };
    if (!cleanEmail) return { success: false, message: "Email talab qilinadi." };
    const cleanPhone = phone.trim().replace(/[\s()-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) return { success: false, message: "Telefon raqamini xalqaro formatda kiriting (+998...)." };
    if (!password || password.length < 8) return { success: false, message: "Parol kamida 8 ta belgidan iborat bo‘lishi kerak." };

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { name: cleanName, full_name: cleanName, phone: cleanPhone, preferred_language: preferredLanguage } },
    });
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Ro‘yxatdan o‘tish so‘rovi qabul qilindi.", data };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Ro‘yxatdan o‘tishda xatolik yuz berdi." };
  }
}


export async function resendSignupConfirmation(email: string): Promise<AuthResponse> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return { success: false, message: "Email manzilini kiriting." };
    const { error } = await supabase.auth.resend({ type: "signup", email: cleanEmail });
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Tasdiqlash xati qayta yuborildi." };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Tasdiqlash xatini yuborib bo‘lmadi." };
  }
}

export async function logout(): Promise<AuthResponse> {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Tizimdan chiqildi." };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Tizimdan chiqib bo‘lmadi." };
  }
}

export async function resetPassword(email: string): Promise<AuthResponse> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return { success: false, message: "Email manzilini kiriting." };
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: RESET_PASSWORD_REDIRECT });
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Parolni tiklash xabari yuborildi." };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Parolni tiklash amalga oshmadi." };
  }
}

export async function updatePassword(password: string): Promise<AuthResponse> {
  try {
    if (!password || password.length < 8) return { success: false, message: "Parol kamida 8 ta belgidan iborat bo‘lishi kerak." };
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Parol muvaffaqiyatli yangilandi.", data };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Parolni yangilab bo‘lmadi." };
  }
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session;
}

/**
 * Permanently delete the signed-in user's CREOVA account and server-side data.
 * The Edge Function verifies the current JWT and performs the privileged cleanup.
 */
export async function deleteAccount(): Promise<AuthResponse> {
  try {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session?.access_token) {
      return { success: false, message: "Hisobni o‘chirish uchun qayta tizimga kiring." };
    }
    const { data, error } = await supabase.functions.invoke("delete-account", { body: {} });
    if (error || data?.success !== true) {
      return { success: false, message: "Hisobni o‘chirish yakunlanmadi. Qayta urinib ko‘ring yoki maxfiylik bo‘yicha yordamga murojaat qiling." };
    }
    await supabase.auth.signOut({ scope: "local" });
    return { success: true, message: "Hisob va unga bog‘langan ma’lumotlar o‘chirildi." };
  } catch {
    return { success: false, message: "Hisobni o‘chirishda xatolik yuz berdi. Qayta urinib ko‘ring." };
  }
}
