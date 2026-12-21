import { createBrowserClient } from "@supabase/ssr";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

interface PacaSecureStoragePlugin {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}

const PacaSecureStorage = registerPlugin<PacaSecureStoragePlugin>("PacaSecureStorage");

const nativeAuthStorage = {
  getItem: async (key: string): Promise<string | null> => {
    const result = await PacaSecureStorage.get({ key });
    return result.value ?? null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    await PacaSecureStorage.set({ key, value });
  },
  removeItem: async (key: string): Promise<void> => {
    await PacaSecureStorage.remove({ key });
  },
};

const hasSupabaseConfig =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let nativeClient: SupabaseClient | null = null;

export function createClient() {
  if (!hasSupabaseConfig) {
    throw new Error("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
    if (!nativeClient) {
      nativeClient = createSupabaseClient(url, anonKey, {
        auth: {
          storage: nativeAuthStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      });
    }
    return nativeClient;
  }

  return createBrowserClient(url, anonKey);
}
