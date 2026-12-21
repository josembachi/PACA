"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageShell } from "../../_components/PageShell";
import { useAuth } from "../../providers";
import { createClient } from "../../../lib/supabase";
import styles from "./security.module.css";

type PairingRequest = {
  id: string;
  device_label: string;
  created_at: string;
  expires_at: string;
  status: "pending" | "approved";
};
type Device = {
  id: string;
  device_id: string;
  device_label: string;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
};

export default function AccountSecurityPage() {
  const { auth, isReady } = useAuth();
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
    setLoading(true);
    setError("");
    try {
      const [
        { data: identity, error: identityError },
        { data: requestData, error: requestError },
        { data: deviceData, error: deviceError },
      ] = await Promise.all([
        supabase.rpc("get_my_paca_identity"),
        supabase.functions.invoke("paca-identity", {
          body: { action: "list_pairing_requests" },
        }),
        supabase
          .from("paca_devices")
          .select("id, device_id, device_label, created_at, last_seen_at, revoked_at")
          .order("created_at", { ascending: false }),
      ]);

      if (identityError) throw identityError;
      if (requestError) throw requestError;
      if (deviceError) throw deviceError;

      setPublicId(Array.isArray(identity) ? identity[0]?.public_id || "" : "");
      setRequests((requestData?.requests || []) as PairingRequest[]);
      setDevices((deviceData || []) as Device[]);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Não foi possível carregar os dados de segurança.",
      );
    } finally {
      setLoading(false);
    }
  }, [auth, supabase]);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const approve = async (request: PairingRequest) => {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        "paca-identity",
        { body: { action: "approve_pairing", request_id: request.id } },
      );
      if (invokeError) throw invokeError;
      if (!data?.code) {
        throw new Error(data?.error || "Não foi possível autorizar o dispositivo.");
      }
      setCodes((current) => ({ ...current, [request.id]: data.code }));
      setMessage(
        "Dispositivo autorizado. Introduz o código no PACA Mobile. O código expira em cinco minutos e só pode ser utilizado uma vez.",
      );
      await refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Não foi possível autorizar o dispositivo.",
      );
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(label);
      setError("");
    } catch {
      setError("Não foi possível copiar automaticamente. Selecciona e copia o texto.");
    }
  };

  if (!isReady) {
    return (
      <PageShell>
        <main className={styles.page} aria-busy="true">
          <section className={styles.card} role="status" aria-live="polite">
            <span className={styles.eyebrow}>PACA IDENTITY</span>
            <h1 className={styles.heroTitle}>A verificar a tua sessão</h1>
            <p className={styles.cardDescription}>
              Estamos a recuperar a sessão da tua conta antes de carregar o teu ID PACA.
            </p>
          </section>
        </main>
      </PageShell>
    );
  }

  if (!auth) {
    return (
      <PageShell>
        <main className={styles.page}>
          <section className={styles.card}>
            <span className={styles.eyebrow}>PACA IDENTITY</span>
            <h1 className={styles.heroTitle}>A tua identidade PACA</h1>
            <p className={styles.cardDescription}>
              Inicia sessão na tua conta para consultar o teu ID e gerir os dispositivos associados.
            </p>
            <Link href="/auth/login" className={styles.primaryButton}>
              Entrar na PACA
            </Link>
          </section>
        </main>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <main className={styles.page}>
        <header className={styles.hero}>
          <span className={styles.eyebrow}>PACA IDENTITY SYSTEM</span>
          <h1 className={styles.heroTitle}>Uma identidade. Todos os teus dispositivos.</h1>
          <p className={styles.heroText}>
            Gere a ligação entre a PACA Web e a PACA Mobile num único lugar.
            O teu identificador é permanente e não substitui a palavra-passe nem os códigos de autorização.
          </p>
          <div className={styles.heroActions}>
            <Link href="/account" className={styles.heroButton}>← Voltar à conta</Link>
            <button type="button" className={styles.heroButton} onClick={() => void refresh()} disabled={loading}>
              {loading ? "A actualizar…" : "↻ Actualizar dados"}
            </button>
          </div>
        </header>

        <div className={styles.content}>
          <div className={styles.column}>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>O teu ID PACA permanente</h2>
                  <p className={styles.cardDescription}>Copia este identificador para associar a aplicação móvel pela primeira vez.</p>
                </div>
                <span className={styles.status}><span className={styles.statusDot} /> Identidade activa</span>
              </div>
              <div className={styles.idPanel}>
                <div className={styles.idLabel}>Identificador da conta</div>
                <code className={styles.idValue}>{publicId || (loading ? "A carregar…" : "ID ainda indisponível")}</code>
                <div className={styles.idFooter}>
                  <span className={styles.codeHint}>Formato: PACA- seguido de 16 caracteres.</span>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={!publicId}
                    onClick={() => void copyText(publicId, "ID PACA copiado para a área de transferência.")}
                  >
                    Copiar ID
                  </button>
                </div>
              </div>
              <p className={styles.note}>
                <span aria-hidden="true">ⓘ</span>
                O ID não é secreto e, sozinho, não permite entrar na tua conta. Nunca partilhes códigos de autorização ou tokens de sessão.
              </p>
            </section>

            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Pedidos de associação</h2>
                  <p className={styles.cardDescription}>Autoriza apenas dispositivos que estás a configurar neste momento.</p>
                </div>
                <span className={styles.status}>{requests.filter((r) => r.status === "pending").length} pendente(s)</span>
              </div>
              {requests.length === 0 ? (
                <div className={styles.empty}>Não existem pedidos de associação neste momento.<br />Quando iniciares a ligação no Mobile, o pedido aparecerá aqui.</div>
              ) : (
                <div className={styles.itemList}>
                  {requests.map((request) => (
                    <article className={styles.item} key={request.id}>
                      <div className={styles.itemTop}>
                        <div>
                          <div className={styles.itemName}>{request.device_label || "Dispositivo PACA"}</div>
                          <div className={styles.itemMeta}>Expira: {new Date(request.expires_at).toLocaleString("pt-PT")}</div>
                        </div>
                        <span className={request.status === "pending" ? styles.pending : styles.approved}>
                          {request.status === "pending" ? "A aguardar autorização" : "Autorizado"}
                        </span>
                      </div>
                      {codes[request.id] ? (
                        <div className={styles.codeBox}>
                          <div className={styles.idLabel}>Código de utilização única</div>
                          <div className={styles.code}>{codes[request.id]}</div>
                          <p className={styles.codeHint}>Introduz este código no PACA Mobile nos próximos cinco minutos.</p>
                          <button
                            type="button"
                            className={styles.secondaryButton}
                            onClick={() => void copyText(codes[request.id], "Código de autorização copiado.")}
                          >
                            Copiar código
                          </button>
                        </div>
                      ) : request.status === "pending" ? (
                        <button
                          type="button"
                          className={styles.primaryButton}
                          disabled={loading}
                          onClick={() => void approve(request)}
                          style={{ marginTop: 13 }}
                        >
                          Autorizar este dispositivo
                        </button>
                      ) : (
                        <p className={styles.codeHint}>Se o código já não estiver disponível, inicia um novo pedido no Mobile.</p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className={styles.column}>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Dispositivos associados</h2>
                  <p className={styles.cardDescription}>Equipamentos ligados à tua identidade PACA.</p>
                </div>
                <span className={styles.status}>{devices.length} dispositivo(s)</span>
              </div>
              {devices.length === 0 ? (
                <div className={styles.empty}>Ainda não tens dispositivos associados.</div>
              ) : (
                <div className={styles.itemList}>
                  {devices.map((device) => (
                    <div className={styles.deviceRow} key={device.id}>
                      <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                        <span className={styles.deviceIcon} aria-hidden="true">▣</span>
                        <div style={{ minWidth: 0 }}>
                          <div className={styles.deviceName}>{device.device_label || "Dispositivo PACA"}</div>
                          <div className={styles.deviceMeta}>Último acesso: {device.last_seen_at ? new Date(device.last_seen_at).toLocaleString("pt-PT") : "Ainda sem registo"}</div>
                        </div>
                      </div>
                      <span className={device.revoked_at ? styles.pending : styles.approved}>
                        {device.revoked_at ? "Revogado" : "Activo"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p className={styles.note}>
                <span aria-hidden="true">ⓘ</span>
                A revogação efectiva de sessões de dispositivos será disponibilizada numa actualização própria.
              </p>
            </section>

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Como ligar a PACA Mobile</h2>
              <ol style={{ display: "grid", gap: 12, margin: "17px 0 0", paddingLeft: 19, fontSize: 12, lineHeight: 1.65 }}>
                <li>Abre a PACA Mobile e copia o ID apresentado nesta página.</li>
                <li>Introduz o ID no Mobile e envia o pedido de associação.</li>
                <li>Volta a esta página e autoriza o dispositivo.</li>
                <li>Copia o código de oito dígitos para o Mobile.</li>
              </ol>
            </section>
          </aside>
        </div>

        {message && <div role="status" className={styles.alert + " " + styles.success}>{message}</div>}
        {error && <div role="alert" className={styles.alert + " " + styles.error}>{error}</div>}
      </main>
    </PageShell>
  );
}
