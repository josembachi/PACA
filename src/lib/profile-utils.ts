import { createClient } from "./supabase";

export async function ensureProfileExists() {
  const supabase = createClient();

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("No authenticated user");
  }

  const { data: created, error } = await supabase.rpc("ensure_mobile_profile");
  if (error) {
    throw new Error(`Failed to ensure account profile: ${error.message}`);
  }

  return Boolean(created);
}
