import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const sha256 = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const constantTimeEqual = (left: string, right: string): boolean => {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let i = 0; i < left.length; i++) result |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return result === 0;
};
const randomToken = (bytes = 32): string => {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...values)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};
const randomCode = (): string => {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 100_000_000;
  return value.toString().padStart(8, "0");
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

async function authenticatedUser(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "start_pairing") {
      const publicId = String(body.public_id || "").trim().toUpperCase();
      const deviceId = String(body.device_id || "");
      const deviceLabel = String(body.device_label || "PACA Mobile").slice(0, 80);
      if (!/^PACA-[A-F0-9]{16}$/.test(publicId)) return json({ error: "ID PACA inválido." }, 400);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId)) {
        return json({ error: "Identificador do dispositivo inválido." }, 400);
      }

      const { data: identity, error: identityError } = await admin.from("paca_identities")
        .select("user_id").eq("public_id", publicId).maybeSingle();
      if (identityError || !identity) return json({ error: "Não foi possível localizar esta identidade PACA." }, 404);

      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { count } = await admin.from("paca_pairing_requests")
        .select("id", { count: "exact", head: true })
        .eq("user_id", identity.user_id).gte("created_at", since);
      if ((count || 0) >= 5) return json({ error: "Demasiados pedidos. Tente novamente mais tarde." }, 429);

      const pollToken = randomToken(32);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const { data: pairing, error: insertError } = await admin.from("paca_pairing_requests").insert({
        user_id: identity.user_id,
        device_id: deviceId,
        device_label: deviceLabel,
        poll_token_hash: await sha256(pollToken),
        status: "pending",
        expires_at: expiresAt,
      }).select("id, expires_at").single();
      if (insertError || !pairing) throw insertError || new Error("Não foi possível criar o pedido.");
      return json({ request_id: pairing.id, poll_token: pollToken, expires_at: pairing.expires_at });
    }

    if (action === "list_pairing_requests") {
      const user = await authenticatedUser(req);
      if (!user) return json({ error: "Sessão Web inválida." }, 401);
      const { data, error } = await admin.from("paca_pairing_requests")
        .select("id, device_label, created_at, expires_at, status")
        .eq("user_id", user.id).in("status", ["pending", "approved"])
        .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
      if (error) throw error;
      return json({ requests: data || [] });
    }

    if (action === "approve_pairing") {
      const user = await authenticatedUser(req);
      if (!user) return json({ error: "Sessão Web inválida." }, 401);
      if (!user.email) return json({ error: "A conta Web não tem um endereço de autenticação compatível." }, 400);

      const requestId = String(body.request_id || "");
      const { data: pairing, error: pairingError } = await admin.from("paca_pairing_requests")
        .select("id, user_id, status, expires_at").eq("id", requestId).maybeSingle();
      if (pairingError || !pairing || pairing.user_id !== user.id || pairing.status !== "pending" ||
          new Date(pairing.expires_at).getTime() <= Date.now()) {
        return json({ error: "Pedido inexistente, expirado ou não pertence a esta conta." }, 404);
      }

      const code = randomCode();
      const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: user.email,
      });
      const tokenHash = linkData?.properties?.hashed_token;
      if (linkError || !tokenHash) throw linkError || new Error("Não foi possível gerar a credencial temporária.");

      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const { data: updated, error: updateError } = await admin.from("paca_pairing_requests").update({
        status: "approved",
        code_hash: await sha256(code),
        auth_token_hash: tokenHash,
        approved_at: new Date().toISOString(),
        expires_at: expiresAt,
      }).eq("id", pairing.id).eq("user_id", user.id).eq("status", "pending").select("id").maybeSingle();
      if (updateError || !updated) throw updateError || new Error("O pedido já foi processado.");
      return json({ approved: true, code, expires_at: expiresAt });
    }

    if (action === "complete_pairing") {
      const requestId = String(body.request_id || "");
      const pollToken = String(body.poll_token || "");
      const code = String(body.code || "").trim();
      if (!requestId || pollToken.length < 32 || !/^[0-9]{8}$/.test(code)) {
        return json({ error: "Código ou pedido inválido." }, 400);
      }

      const { data: pairing, error: pairingError } = await admin.from("paca_pairing_requests")
        .select("id, user_id, device_id, device_label, poll_token_hash, code_hash, auth_token_hash, status, expires_at, attempt_count")
        .eq("id", requestId).maybeSingle();
      if (pairingError || !pairing || pairing.status !== "approved" ||
          new Date(pairing.expires_at).getTime() <= Date.now()) {
        return json({ error: "Pedido expirado ou ainda não autorizado no PACA Web." }, 400);
      }

      const [pollHash, codeHash] = await Promise.all([sha256(pollToken), sha256(code)]);
      if (!constantTimeEqual(pollHash, pairing.poll_token_hash)) {
        return json({ error: "Pedido de recuperação inválido." }, 401);
      }
      if ((pairing.attempt_count || 0) >= 5) {
        return json({ error: "Limite de tentativas atingido. Inicia um novo pedido." }, 429);
      }
      if (!pairing.code_hash || !constantTimeEqual(codeHash, pairing.code_hash) || !pairing.auth_token_hash) {
        const nextAttempts = (pairing.attempt_count || 0) + 1;
        const lockUpdate = await admin.from("paca_pairing_requests").update({
          attempt_count: nextAttempts,
          ...(nextAttempts >= 5 ? { status: "denied", code_hash: null, auth_token_hash: null } : {}),
        }).eq("id", pairing.id).eq("status", "approved").eq("attempt_count", pairing.attempt_count);
        if (lockUpdate.error) throw lockUpdate.error;
        return json({
          error: nextAttempts >= 5
            ? "Limite de tentativas atingido. Inicia um novo pedido."
            : "Código de verificação incorrecto.",
          attempts_remaining: Math.max(0, 5 - nextAttempts),
        }, nextAttempts >= 5 ? 429 : 401);
      }

      const { data: consumed, error: consumeError } = await admin.from("paca_pairing_requests")
        .update({ status: "consumed", consumed_at: new Date().toISOString() })
        .eq("id", pairing.id).eq("status", "approved").eq("attempt_count", pairing.attempt_count)
        .select("id").maybeSingle();
      if (consumeError || !consumed) return json({ error: "Este código já foi utilizado ou excedeu as tentativas." }, 409);

      return json({
        token_hash: pairing.auth_token_hash,
        user_id: pairing.user_id,
        device_id: pairing.device_id,
        device_label: pairing.device_label,
      });
    }

    if (action === "register_existing_session") {
      const user = await authenticatedUser(req);
      if (!user) return json({ error: "Sessão Mobile inválida." }, 401);
      const deviceId = String(body.device_id || "");
      const deviceLabel = String(body.device_label || "PACA Mobile").slice(0, 80);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId)) {
        return json({ error: "Identificador do dispositivo inválido." }, 400);
      }
      const { error } = await admin.from("paca_devices").upsert({
        user_id: user.id,
        device_id: deviceId,
        device_label: deviceLabel,
        last_seen_at: new Date().toISOString(),
        revoked_at: null,
      }, { onConflict: "user_id,device_id" });
      if (error) throw error;
      return json({ registered: true, migrated_existing_session: true });
    }

    if (action === "register_device") {
      const user = await authenticatedUser(req);
      if (!user) return json({ error: "Sessão Mobile inválida." }, 401);
      const deviceId = String(body.device_id || "");
      const deviceLabel = String(body.device_label || "PACA Mobile").slice(0, 80);
      const requestId = String(body.request_id || "");
      const { data: pairing, error: pairingError } = await admin.from("paca_pairing_requests")
        .select("id, user_id, device_id, status").eq("id", requestId).maybeSingle();
      if (pairingError || !pairing || pairing.user_id !== user.id ||
          pairing.device_id !== deviceId || pairing.status !== "consumed") {
        return json({ error: "Associação de dispositivo não validada." }, 403);
      }
      const { error } = await admin.from("paca_devices").upsert({
        user_id: user.id, device_id: deviceId, device_label: deviceLabel,
        last_seen_at: new Date().toISOString(), revoked_at: null,
      }, { onConflict: "user_id,device_id" });
      if (error) throw error;
      return json({ registered: true });
    }

    return json({ error: "Acção desconhecida." }, 400);
  } catch (error) {
    console.error("paca-identity error:", error);
    return json({ error: "Ocorreu um erro interno no serviço de identidade." }, 500);
  }
});
