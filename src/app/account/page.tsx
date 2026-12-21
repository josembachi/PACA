"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageShell } from "../_components/PageShell";
import { useAuth, useI18n } from "../providers";
import { createClient } from "../../lib/supabase";
import styles from "./account.module.css";

export default function AccountPage() {
  const { t } = useI18n();
  const { auth, isReady } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const [avatarUrl, setAvatarUrl] = useState(auth?.user.avatarUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const effectiveAvatar = useMemo(() => {
    const draft = avatarUrl.trim();
    return draft || auth?.user.avatarUrl || "";
  }, [avatarUrl, auth?.user.avatarUrl]);

  return (
    <PageShell>
      <div className={styles.page}>
        <header className={styles.header}>
          <div className={styles.heading}>
            <span className={styles.eyebrow}>PACA · CONTA</span>
            <h1 className={styles.title}>O meu perfil</h1>
            <p className={styles.subtitle}>
              {auth ? "Gere os teus dados pessoais e as definições da conta." : "Inicia sessão para consultar o teu perfil."}
            </p>
          </div>
          {auth ? (
            <Link href="/auth/logout" className={styles.logout}>{t("nav.logout")}</Link>
          ) : (
            <Link href="/auth/login" className={styles.primaryButton}>{t("nav.login")}</Link>
          )}
        </header>

        {!isReady ? (
          <section className={styles.card} role="status" aria-live="polite">
            <p className={styles.muted}>A verificar a tua sessão PACA…</p>
          </section>
        ) : !auth ? (
          <section className={styles.card}>
            <p className={styles.muted}>{t("state.loginRequired")}</p>
          </section>
        ) : (
          <>
          <section className={styles.securityCard} aria-label="ID PACA e Segurança">
            <div>
              <span className={styles.eyebrow}>ACESSO DIRECTO</span>
              <h2 className={styles.cardTitle}>ID PACA e Segurança</h2>
              <p className={styles.cardDescription}>Consulta o teu ID permanente, autoriza a PACA Mobile e gere os dispositivos associados à tua conta.</p>
            </div>
            <Link href="/account/security" className={styles.securityLink}>ABRIR ID PACA E SEGURANÇA <span aria-hidden="true">→</span></Link>
          </section>
          <div className={styles.layout}>
            <section className={styles.card}>
              <div className={styles.cardHeading}>
                <div>
                  <h2 className={styles.cardTitle}>Fotografia de perfil</h2>
                  <p className={styles.cardDescription}>Adiciona uma imagem através de um endereço HTTPS.</p>
                </div>
              </div>

              <div className={styles.avatarRow}>
                <div className={styles.avatar}>
                  {effectiveAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={effectiveAvatar} alt="Fotografia de perfil" referrerPolicy="no-referrer" />
                  ) : (
                    <span>{auth.user.name.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <label className={styles.fieldLabel} htmlFor="avatar-url">Endereço da imagem</label>
                <input
                  id="avatar-url"
                  className={styles.input}
                  type="url"
                  inputMode="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://exemplo.com/fotografia.jpg"
                />
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    setStatus(null);
                    try {
                      const { error } = await supabase.auth.updateUser({
                        data: { avatarUrl: avatarUrl.trim() || undefined },
                      });
                      if (error) throw error;
                      setStatus("Fotografia guardada com sucesso.");
                    } catch (error) {
                      setStatus((error as Error).message || "Não foi possível guardar as alterações.");
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  {saving ? "A guardar…" : "Guardar fotografia"}
                </button>
              </div>
              {status && <p className={styles.status} role="status">{status}</p>}
            </section>

            <section className={styles.card}>
              <div className={styles.cardHeading}>
                <div>
                  <h2 className={styles.cardTitle}>Dados da conta</h2>
                  <p className={styles.cardDescription}>Informações associadas à tua conta PACA.</p>
                </div>
              </div>
              <dl className={styles.details}>
                <div className={styles.detailRow}><dt>Nome</dt><dd>{auth.user.name}</dd></div>
                <div className={styles.detailRow}><dt>E-mail</dt><dd>{auth.user.email}</dd></div>
                <div className={styles.detailRow}><dt>Tipo de conta</dt><dd>{auth.user.role === "STUDENT" ? "Aluno" : auth.user.role === "TUTOR" ? "Professor" : auth.user.role}</dd></div>
                <div className={styles.detailRow}><dt>E-mail verificado</dt><dd>{auth.user.isVerified ? "Sim" : "Não"}</dd></div>
              </dl>
            </section>

            {auth.user.role === "TUTOR" && (
              <Link href="/tutor/profile" className={styles.secondaryLink}>Editar perfil de professor</Link>
            )}
          </div>
          </>
        )}
      </div>
    </PageShell>
  );
}
