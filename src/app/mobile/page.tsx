"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { SocialLogin } from "@capgo/capacitor-social-login";
import { Capacitor } from "@capacitor/core";
import { useAuth } from "@/app/providers";
import { createClient } from "@/lib/supabase";
import { useMessaging } from "@/hooks/useMessaging";
import { useChatRealtime } from "@/hooks/useChatRealtime";
import { useNotificationPreferences } from "@/hooks/useNotifications";

const tabs = ["chat", "activity", "classes", "wallet", "more"] as const;
type Tab = (typeof tabs)[number];

export default function MobileAppPage() {
  const { auth, login, logout, register, isReady } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>("chat");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const socialLoginReady = useRef<Promise<void> | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"STUDENT" | "PARENT" | "TUTOR">("STUDENT");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [profile, setProfile] = useState<{ name: string; role: string; avatar_url: string | null; is_verified: boolean } | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const { preferences, updatePreferences } = useNotificationPreferences(auth?.user.id || null);

  const {
    conversations,
    messages,
    loading,
    error: messagingError,
    fetchConversations,
    fetchMessages,
    sendMessage,
    markAsRead,
  } = useMessaging(auth?.user.id || null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    socialLoginReady.current = SocialLogin.initialize({
      google: {
        webClientId:
          process.env.NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
          "279541118482-813u9g1vbpm20ekg4siqgmsj1uijfuic.apps.googleusercontent.com",
        mode: "online",
      },
    });
  }, []);

  useEffect(() => {
    if (!auth) {
      setProfile(null);
      return;
    }

    let active = true;
    supabase
      .from("profiles")
      .select("name, role, avatar_url, is_verified")
      .eq("id", auth.user.id)
      .single()
      .then(({ data }) => {
        if (active) {
          setProfile(data);
          setRole(data?.role === "TUTOR" ? "TUTOR" : data?.role === "PARENT" ? "PARENT" : "STUDENT");
        }
      });

    fetchConversations();
    return () => {
      active = false;
    };
  }, [auth, fetchConversations, supabase]);

  useEffect(() => {
    if (!selectedConversationId) return;
    fetchMessages(selectedConversationId);
    markAsRead(selectedConversationId);
  }, [selectedConversationId, fetchMessages, markAsRead]);

  useChatRealtime({
    conversationId: selectedConversationId || "",
    userId: auth?.user.id || "",
    onMessageReceived: (message) => {
      fetchMessages(selectedConversationId || "");
    },
    onTypingStatusChange: () => undefined,
  });

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (mode === "login") {
        await login({ email, password });
      } else {
        await register({ name, email, password, role });
        try {
          await login({ email, password });
        } catch {
          setMode("login");
          setConfirmationRequired(true);
          setError("Conta criada. Confirme o email antes de entrar ou reenvie a confirmação.");
        }
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Nao foi possivel continuar.";
      const needsConfirmation = /email.*confirm|confirm.*email|not confirmed/i.test(message);
      setConfirmationRequired(needsConfirmation);
      if (needsConfirmation) {
        setError("Confirme o email antes de entrar. Reenvie a confirmação ou aguarde o email na caixa de entrada.");
      } else if (/invalid login credentials|invalid_credentials/i.test(message)) {
        setError("Email ou palavra-passe incorretos. Se acabou de criar a conta, tente novamente após confirmar o email.");
      } else if (/email.*taken|already registered|already exists/i.test(message)) {
        setError("Esta conta já existe. Use Entrar em vez de Criar conta.");
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const signInGoogle = async () => {
    setBusy(true);
    setError("");

    if (Capacitor.isNativePlatform()) {
      try {
        await socialLoginReady.current;
        const login = await SocialLogin.login({
          provider: "google",
          options: {
            filterByAuthorizedAccounts: false,
            autoSelectEnabled: false,
          },
        });

        const result = login.result;
        if (!result || result.responseType !== "online" || !("idToken" in result) || !result.idToken) {
          throw new Error("Google não devolveu a autenticação necessária.");
        }

        const { error: authError } = await supabase.auth.signInWithIdToken({
          provider: "google",
          token: result.idToken,
        });

        if (authError) throw authError;
        setBusy(false);
        setError("");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Nao foi possivel entrar com Google.");
        setBusy(false);
      }
      return;
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${origin}/auth/callback?next=/mobile` },
    });

    if (oauthError) {
      setError(oauthError.message);
      setBusy(false);
    }
  };

  const sendDraft = async () => {
    if (!selectedConversationId || !draft.trim()) return;
    await sendMessage({ conversationId: selectedConversationId, content: draft.trim() });
    setDraft("");
  };

  if (!isReady) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center bg-[var(--background)] px-5">
        <p className="text-sm text-[var(--foreground)]/60">A verificar a sessão PACA...</p>
      </main>
    );
  }

  if (!auth) {
    return (
      <main className="mx-auto min-h-dvh max-w-md bg-[var(--background)] px-5 py-10">
        <div className="mb-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-lg font-bold text-white">P</div>
          <div>
            <p className="text-xl font-bold">PACA Mobile</p>
            <p className="text-sm text-[var(--foreground)]/60">Aprender, ensinar e conversar</p>
          </div>
        </div>

        <h1 className="text-2xl font-bold">{mode === "login" ? "Entrar" : "Criar conta"}</h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">
          {mode === "login" ? "Use a sua conta PACA." : "Escolha como deseja usar o PACA."}
        </p>

        <form onSubmit={submitAuth} className="mt-6 space-y-3">
          {mode === "register" && (
            <>
              <input className="ui-field" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome" required autoComplete="name" />
              <select className="ui-field" value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
                <option value="STUDENT">Aluno</option>
                <option value="PARENT">Encarregado</option>
                <option value="TUTOR">Professor / Tutor</option>
              </select>
            </>
          )}
          <input className="ui-field" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" required autoComplete="email" />
          <input className="ui-field" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Palavra-passe" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} />
          {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>}
          {confirmationRequired && (
            <button
              type="button"
              disabled={busy || !email.trim()}
              onClick={async () => {
                setBusy(true);
                setError("");
                const { error: resendError } = await supabase.auth.resend({ type: "signup", email: email.trim() });
                setBusy(false);
                setError(resendError ? resendError.message : "Novo email de confirmacao enviado.");
              }}
              className="ui-btn ui-btn-block"
            >
              Reenviar confirmacao por email
            </button>
          )}
          <button disabled={busy} className="ui-btn ui-btn-primary ui-btn-block" type="submit">
            {busy ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
          </button>
        </form>

        <button disabled={busy} onClick={signInGoogle} className="ui-btn ui-btn-block mt-3" type="button">
          Continuar com Google
        </button>

        <button className="mt-5 w-full text-sm font-semibold text-[var(--accent)]" type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? "Criar uma conta" : "Já tenho conta"}
        </button>
      </main>
    );
  }

  const selected = conversations.find((conversation) => conversation.id === selectedConversationId);

  return (
    <main className="mx-auto min-h-dvh max-w-md bg-[var(--background)] pb-[76px]">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--card)] px-4">
        {selectedConversationId ? (
          <button onClick={() => setSelectedConversationId(null)} className="font-semibold" type="button">← Voltar</button>
        ) : (
          <div>
            <p className="text-lg font-bold">PACA</p>
            <p className="text-xs text-[var(--foreground)]/60">{profile?.name || auth.user.name}</p>
          </div>
        )}
        {selectedConversationId && <p className="max-w-[220px] truncate font-semibold">{selected?.parent?.name || selected?.tutor?.name || "Conversa"}</p>}
        <button onClick={() => setTab("more")} className="h-9 w-9 overflow-hidden rounded-full bg-[var(--accent)] text-sm font-bold text-white" type="button">
          {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : (profile?.name || auth.user.name).slice(0, 1).toUpperCase()}
        </button>
      </header>

      {selectedConversationId ? (
        <section className="flex h-[calc(100dvh-140px)] flex-col">
          <div className="flex-1 overflow-y-auto px-3 py-4">
            {loading && <p className="text-center text-sm text-[var(--foreground)]/50">A carregar...</p>}
            {messagingError && <p className="text-center text-sm text-red-500">{messagingError}</p>}
            {[...messages].reverse().map((message) => (
              <div key={message.id} className={`mb-2 flex ${message.senderId === auth.user.id ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm ${message.senderId === auth.user.id ? "rounded-br-md bg-[var(--accent)] text-white" : "rounded-bl-md border border-[var(--border)] bg-[var(--card)]"}`}>
                  {message.content}
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 border-t border-[var(--border)] bg-[var(--card)] p-3">
            <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void sendDraft(); }} className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--background)] px-4 py-2 text-sm outline-none" placeholder="Mensagem" />
            <button onClick={sendDraft} className="rounded-full bg-[var(--accent)] px-4 text-sm font-bold text-white" type="button">Enviar</button>
          </div>
        </section>
      ) : (
        <div className="px-3 py-3">
          {tab === "chat" && (
            <section>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <button onClick={() => setTab("classes")} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-left" type="button">
                  <p className="text-sm font-bold">Aulas gratuitas</p>
                  <p className="mt-1 text-xs text-[var(--foreground)]/60">Começar sem pagar</p>
                </button>
                <button onClick={() => setTab("more")} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-left" type="button">
                  <p className="text-sm font-bold">Novo encontro</p>
                  <p className="mt-1 text-xs text-[var(--foreground)]/60">Reservar uma aula</p>
                </button>
              </div>

              {loading ? <p className="py-8 text-center text-sm text-[var(--foreground)]/50">A carregar conversas...</p> : conversations.length === 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-center">
                  <p className="font-semibold">Ainda não existem conversas</p>
                  <p className="mt-1 text-sm text-[var(--foreground)]/60">Encontre um tutor para começar.</p>
                </div>
              ) : conversations.map((conversation) => {
                const other = conversation.tutorId === auth.user.id ? conversation.parent : conversation.tutor;
                const name = other?.name || "Conversa PACA";
                return (
                  <button key={conversation.id} onClick={() => setSelectedConversationId(conversation.id)} className="flex w-full items-center gap-3 border-b border-[var(--border)] px-1 py-3 text-left" type="button">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/15 text-sm font-bold text-[var(--accent)]">
                      {name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{name}</p>
                      <p className="truncate text-xs text-[var(--foreground)]/60">{conversation.lastMessage?.content || "Abrir conversa"}</p>
                    </div>
                    {(conversation.unreadCount ?? 0) > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">{conversation.unreadCount}</span>}
                  </button>
                );
              })}
            </section>
          )}

          {tab === "activity" && (
            <section className="space-y-2">
              <p className="px-1 pb-2 text-sm font-bold">Atividade</p>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
                <p className="text-sm font-semibold">Sem novidades no momento</p>
                <p className="mt-1 text-xs text-[var(--foreground)]/60">Mensagens, aulas e pagamentos aparecerão aqui.</p>
              </div>
            </section>
          )}

          {tab === "classes" && (
            <section>
              <div className="mb-3">
                <p className="text-lg font-bold">Aulas gratuitas</p>
                <p className="mt-1 text-sm text-[var(--foreground)]/60">Comece sem pagar e conheça tutores.</p>
              </div>
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                <p className="text-xs font-bold text-emerald-700">GRATUITA · 0 Kz</p>
                <p className="mt-2 font-bold">Comunidade Aberta de Estudos</p>
                <p className="mt-1 text-sm text-[var(--foreground)]/65">Sessão aberta para iniciantes.</p>
                <button className="mt-3 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white" type="button" onClick={() => setTab("chat")}>Inscrever-me</button>
              </div>
            </section>
          )}

          {tab === "wallet" && (
            <section>
              <div className="rounded-2xl bg-[var(--accent)] p-5 text-white">
                <p className="text-xs font-semibold opacity-80">Carteira PACA</p>
                <p className="mt-2 text-2xl font-bold">Dados reais em breve</p>
                <p className="mt-1 text-xs opacity-80">Depósitos e escrow são protegidos pelo servidor.</p>
              </div>
            </section>
          )}

          {tab === "more" && (
            <section className="space-y-2">
              <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-lg font-bold text-white">
                  {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full rounded-full object-cover" /> : (profile?.name || auth.user.name).slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <p className="font-bold">{profile?.name || auth.user.name}</p>
                  <p className="text-xs text-[var(--foreground)]/60">{profile?.role || auth.user.role}{profile?.is_verified ? " · Verificado" : ""}</p>
                </div>
              </div>

              {preferences && (
                <label className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
                  <span>
                    <span className="block text-sm font-semibold">Notificações por email</span>
                    <span className="block text-xs text-[var(--foreground)]/60">Mensagens e propostas</span>
                  </span>
                  <input type="checkbox" checked={preferences.newMessageEmail} onChange={(event) => void updatePreferences({ newMessageEmail: event.target.checked })} />
                </label>
              )}

              <button onClick={() => void supabase.auth.updateUser({ data: { presence: "ONLINE" } }).then(() => setProfile(profile))} className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-left text-sm font-semibold" type="button">Disponibilidade: Disponível</button>
              <button onClick={() => void logout()} className="w-full rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-left text-sm font-bold text-red-600" type="button">Terminar sessão</button>
            </section>
          )}
        </div>
      )}

      {!selectedConversationId && (
        <nav className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-md -translate-x-1/2 grid-cols-5 border-t border-[var(--border)] bg-[var(--card)] px-1 pb-[env(safe-area-inset-bottom)] pt-2">
          {([
            ["chat", "Chat"],
            ["activity", "Atividade"],
            ["classes", "Aulas"],
            ["wallet", "Carteira"],
            ["more", "Mais"],
          ] as [Tab, string][]).map(([value, label]) => (
            <button key={value} onClick={() => setTab(value)} className={`flex min-h-12 flex-col items-center justify-center text-xs ${tab === value ? "font-bold text-[var(--accent)]" : "text-[var(--foreground)]/60"}`} type="button">
              <span className="mb-1 h-5 w-5 rounded-full border-2 border-current" />
              {label}
            </button>
          ))}
        </nav>
      )}
    </main>
  );
}
