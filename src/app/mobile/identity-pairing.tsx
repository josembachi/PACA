"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
const ID_KEY = "paca.identity.public_id";
const DEVICE_KEY = "paca.identity.device_id";
export default function IdentityPairing() {
  const supabase = useMemo(() => createClient(), []);
  const [publicId, setPublicId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [pollToken, setPollToken] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const savedId = window.localStorage.getItem(ID_KEY);
    if (savedId) setPublicId(savedId);
    let savedDeviceId = window.localStorage.getItem(DEVICE_KEY);
    if (!savedDeviceId) {
      savedDeviceId = window.crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, savedDeviceId);
    }
    setDeviceId(savedDeviceId);
  }, []);
  const startPairing = async () => {
    if (!/^PACA-[A-Fa-f0-9]{16}$/.test(publicId.trim())) {
      setError("Introduza o ID PACA que criou na versão Web.");
      return;
    }
    setBusy(true); setError(""); setStatus(""); setCode("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("paca-identity", {
        body: { action: "start_pairing", public_id: publicId.trim().toUpperCase(), device_id: deviceId, device_label: "PACA Mobile Android" },
      });
      if (invokeError) throw invokeError;
      if (!data?.request_id || !data?.poll_token) throw new Error(data?.error || "Não foi possível iniciar a associação.");
      setRequestId(data.request_id); setPollToken(data.poll_token);
      setStatus("Pedido enviado. Abra o PACA Web, entre em Conta > Segurança e autorize este dispositivo. O código aparecerá nessa página.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível enviar o pedido.");
    } finally { setBusy(false); }
  };
  const completePairing = async () => {
    if (!requestId || !pollToken || !/^[0-9]{8}$/.test(code.trim())) {
      setError("Introduza o código de oito dígitos apresentado no PACA Web."); return;
    }
    setBusy(true); setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("paca-identity", {
        body: { action: "complete_pairing", request_id: requestId, poll_token: pollToken, code: code.trim() },
      });
      if (invokeError) throw invokeError;
      if (!data?.token_hash) throw new Error(data?.error || "A autorização não foi encontrada.");
      const { error: authError } = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: "magiclink" });
      if (authError) throw authError;
      window.localStorage.setItem(ID_KEY, publicId.trim().toUpperCase());
      const { error: deviceError } = await supabase.functions.invoke("paca-identity", {
        body: { action: "register_device", request_id: requestId, device_id: deviceId, device_label: "PACA Mobile Android" },
      });
      setStatus(deviceError ? "Sessão iniciada. O registo do dispositivo será concluído na próxima sincronização." : "Dispositivo associado. A abrir a tua conta PACA...");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível concluir a associação.");
    } finally { setBusy(false); }
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-[var(--background)] px-5 py-10">
      <div className="mb-8 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold text-white">P</div>
        <div><p className="text-xl font-bold">PACA Mobile</p><p className="text-sm text-[var(--foreground)]/60">A tua identidade, em todos os dispositivos.</p></div>
      </div>
      <h1 className="text-2xl font-bold">Associar à conta PACA</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--foreground)]/65">A tua conta é criada e gerida no PACA Web. Associa este telemóvel para acederes aos mesmos dados, perfil e conversas.</p>
      <div className="mt-6 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <label className="block text-sm font-semibold" htmlFor="paca-public-id">ID da conta PACA Web</label>
        <input id="paca-public-id" className="ui-field" value={publicId} onChange={(event) => setPublicId(event.target.value.toUpperCase())} placeholder="PACA-XXXXXXXXXXXXXXXX" autoCapitalize="characters" autoCorrect="off" spellCheck={false} disabled={busy || Boolean(requestId)} />
        {requestId ? (
          <>
            <div className="rounded-xl bg-[var(--accent)]/10 p-3 text-sm"><p className="font-semibold">Pedido enviado</p><p className="mt-1 text-[var(--foreground)]/70">Aprova o novo dispositivo no PACA Web. Depois, introduz aqui o código de oito dígitos.</p></div>
            <label className="block text-sm font-semibold" htmlFor="paca-pair-code">Código de autorização</label>
            <input id="paca-pair-code" className="ui-field text-center text-xl tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="00000000" />
            <button type="button" disabled={busy || code.length !== 8} onClick={() => void completePairing()} className="ui-btn ui-btn-primary ui-btn-block">{busy ? "A validar..." : "Confirmar e entrar"}</button>
            <button type="button" disabled={busy} onClick={() => { setRequestId(""); setPollToken(""); setCode(""); setStatus(""); setError(""); }} className="w-full py-2 text-sm font-semibold text-[var(--accent)]">Cancelar e iniciar novamente</button>
          </>
        ) : (
          <button type="button" disabled={busy || !deviceId} onClick={() => void startPairing()} className="ui-btn ui-btn-primary ui-btn-block">{busy ? "A enviar pedido..." : "Enviar pedido de associação"}</button>
        )}
      </div>
      {status && <p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700">{status}</p>}
      {error && <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
      <p className="mt-6 text-center text-xs text-[var(--foreground)]/50">O ID identifica a tua conta, mas só a autorização feita dentro da tua sessão Web permite entrar.</p>
    </main>
  );
}
