"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageShell } from "../../_components/PageShell";
import { useAuth } from "../../providers";
import { createClient } from "../../../lib/supabase";
type PairingRequest = { id: string; device_label: string; created_at: string; expires_at: string; status: "pending" | "approved" };
type Device = { id: string; device_id: string; device_label: string; created_at: string; last_seen_at: string; revoked_at: string | null };
export default function AccountSecurityPage() {
  const { auth } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const [publicId, setPublicId] = useState("");
  const [requests, setRequests] = useState<PairingRequest[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    if (!auth) return;
    setLoading(true); setError("");
    try {
      const [{ data: identity, error: identityError }, { data: requestData, error: requestError }, { data: deviceData, error: deviceError }] = await Promise.all([
        supabase.rpc("get_my_paca_identity"),
        supabase.functions.invoke("paca-identity", { body: { action: "list_pairing_requests" } }),
        supabase.from("paca_devices").select("id, device_id, device_label, created_at, last_seen_at, revoked_at").order("created_at", { ascending: false }),
      ]);
      if (identityError) throw identityError;
      if (requestError) throw requestError;
      if (deviceError) throw deviceError;
      setPublicId(Array.isArray(identity) ? identity[0]?.public_id || "" : "");
      setRequests((requestData?.requests || []) as PairingRequest[]);
      setDevices((deviceData || []) as Device[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível carregar a segurança da conta.");
    } finally { setLoading(false); }
  }, [auth, supabase]);
  useEffect(() => {
    void refresh();
    const refreshInterval = window.setInterval(() => { void refresh(); }, 8000);
    return () => window.clearInterval(refreshInterval);
  }, [refresh]);
  const approve = async (request: PairingRequest) => {
    setError(""); setMessage(""); setLoading(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("paca-identity", { body: { action: "approve_pairing", request_id: request.id } });
      if (invokeError) throw invokeError;
      if (!data?.code) throw new Error(data?.error || "Não foi possível aprovar o dispositivo.");
      setCodes((current) => ({ ...current, [request.id]: data.code }));
      setMessage("Dispositivo autorizado. Introduz este código no PACA Mobile. Expira em cinco minutos e só pode ser utilizado uma vez.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível aprovar o dispositivo.");
    } finally { setLoading(false); }
  };
  const copyId = async () => { await navigator.clipboard.writeText(publicId); setMessage("ID PACA copiado."); };
  if (!auth) return <PageShell><div className="mx-auto max-w-2xl glass-panel p-8"><h1 className="text-2xl font-semibold">Segurança PACA</h1><p className="mt-3 text-sm ui-muted">Inicia sessão para gerir a tua identidade e os dispositivos.</p><Link href="/auth/login" className="ui-btn ui-btn-primary mt-5">Entrar</Link></div></PageShell>;
  return (
    <PageShell>
      <div className="mx-auto max-w-3xl space-y-5 glass-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">Identidade e segurança PACA</h1><p className="mt-1 text-sm ui-muted">A mesma identidade para a Web e para o Mobile.</p></div><Link href="/account" className="ui-btn">Voltar à conta</Link></div>
        <section className="rounded-2xl border p-5" style={{ borderColor: "var(--divider)", background: "var(--card)" }}>
          <p className="text-sm font-semibold">O teu ID PACA permanente</p><p className="mt-1 text-xs ui-muted">Este identificador não é uma palavra-passe. Nunca o uses como prova de propriedade da conta.</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><code className="text-xl font-bold tracking-wide">{publicId || (loading ? "A carregar..." : "Ainda não disponível")}</code><button type="button" disabled={!publicId} onClick={() => void copyId()} className="ui-btn ui-btn-primary">Copiar ID</button></div>
        </section>
        <section className="rounded-2xl border p-5" style={{ borderColor: "var(--divider)", background: "var(--card)" }}>
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Pedidos de associação</h2><p className="mt-1 text-xs ui-muted">Confirma apenas dispositivos que estás a configurar.</p></div><button type="button" disabled={loading} onClick={() => void refresh()} className="ui-btn">Actualizar</button></div>
          {requests.length === 0 ? <p className="mt-4 text-sm ui-muted">Não existem pedidos pendentes.</p> : (
            <div className="mt-4 space-y-3">{requests.map((request) => (
              <div key={request.id} className="rounded-xl border p-4" style={{ borderColor: "var(--divider)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{request.device_label}</p><p className="text-xs ui-muted">Expira: {new Date(request.expires_at).toLocaleString("pt-PT")}</p></div><span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold">{request.status === "pending" ? "A aguardar autorização" : "Autorizado"}</span></div>
                {codes[request.id] ? <div className="mt-3 rounded-xl bg-emerald-500/10 p-3"><p className="text-xs font-semibold text-emerald-700">Código de utilização única</p><p className="mt-1 font-mono text-2xl font-bold tracking-[0.25em]">{codes[request.id]}</p><button type="button" onClick={() => void navigator.clipboard.writeText(codes[request.id])} className="mt-2 text-sm font-semibold text-emerald-700">Copiar código</button></div> : request.status === "pending" ? <button type="button" disabled={loading} onClick={() => void approve(request)} className="ui-btn ui-btn-primary mt-3">Autorizar este dispositivo</button> : <p className="mt-3 text-xs ui-muted">Se o código não estiver disponível, inicia um novo pedido no Mobile.</p>}
              </div>
            ))}</div>
          )}
        </section>
        <section className="rounded-2xl border p-5" style={{ borderColor: "var(--divider)", background: "var(--card)" }}>
          <h2 className="font-semibold">Dispositivos associados</h2>
          {devices.length === 0 ? <p className="mt-3 text-sm ui-muted">Ainda não existem dispositivos associados.</p> : <div className="mt-3 space-y-2">{devices.map((device) => (
            <div key={device.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3" style={{ borderColor: "var(--divider)" }}>
              <div><p className="text-sm font-semibold">{device.device_label}</p><p className="text-xs ui-muted">Último acesso: {new Date(device.last_seen_at).toLocaleString("pt-PT")}</p></div><span className={"text-xs font-semibold " + (device.revoked_at ? "text-red-600" : "text-emerald-700")}>{device.revoked_at ? "Revogado" : "Activo"}</span>
            </div>
          ))}</div>}
        </section>
        {message && <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700">{message}</p>}
        {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
      </div>
    </PageShell>
  );
}
