"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { AuthenticatedUser, AuthResponse, LoginPayload, RegisterPayload, UserRole } from "../lib/types";
import { createClient } from "../lib/supabase";

type AuthContextValue = {
    auth: AuthResponse | null;
    login: (payload: LoginPayload) => Promise<AuthResponse>;
    signIn: (email: string, password: string) => Promise<AuthResponse>;
    register: (payload: RegisterPayload) => Promise<{ ok: true }>;
    logout: () => Promise<void>;
    signOut: () => Promise<void>;
    sessionExpired: boolean;
    isReady: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const VALID_ROLES = new Set<UserRole>(["STUDENT", "PARENT", "TUTOR", "AGENCY", "ADMIN"]);

export function useAuth(): AuthContextValue {
    const value = useContext(AuthContext);
    if (!value) throw new Error("useAuth must be used within AuthProvider");
    return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [auth, setAuth] = useState<AuthResponse | null>(null);
    const [sessionExpired, setSessionExpired] = useState(false);
    const [isReady, setIsReady] = useState(false);
    const sessionGeneration = useRef(0);
    const supabase = useMemo(() => createClient(), []);

    const createAuthResponse = useCallback(async (session: Session): Promise<AuthResponse> => {
        const { data: profile, error } = await supabase
            .from("profiles")
            .select("name, role, avatar_url")
            .eq("id", session.user.id)
            .maybeSingle();

        if (error) {
            // Keep sign-in available during a temporary profile API outage.
            // Never use editable user_metadata.role for authorization.
            console.error("Could not load PACA profile:", error.message);
        }

        const metadataName = session.user.user_metadata?.name;
        const email = session.user.email ?? "";
        const profileRole = profile?.role;
        const role: UserRole = VALID_ROLES.has(profileRole as UserRole)
            ? profileRole as UserRole
            : "STUDENT";

        const user: AuthenticatedUser = {
            id: session.user.id,
            email,
            name: profile?.name || (typeof metadataName === "string" ? metadataName : "") || email.split("@")[0] || "Utilizador PACA",
            role,
            isVerified: Boolean(session.user.email_confirmed_at),
            avatarUrl: profile?.avatar_url ?? null,
        };

        return { accessToken: session.access_token, user };
    }, [supabase]);

    useEffect(() => {
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, session) => {
            const generation = ++sessionGeneration.current;

            if (!session) {
                setAuth(null);
                setIsReady(true);
                if (event === "SIGNED_OUT") setSessionExpired(false);
                return;
            }

            setIsReady(false);
            // Supabase warns against making another Supabase request inside this callback.
            // Defer profile hydration and discard stale responses after a sign-out/new login.
            setTimeout(() => {
                void createAuthResponse(session).then((response) => {
                    if (generation !== sessionGeneration.current) return;
                    setAuth(response);
                    setSessionExpired(false);
                    setIsReady(true);
                }).catch((error: unknown) => {
                    if (generation !== sessionGeneration.current) return;
                    console.error("PACA session hydration failed:", error);
                    setAuth(null);
                    setIsReady(true);
                });
            }, 0);
        });

        return () => {
            sessionGeneration.current += 1;
            subscription.unsubscribe();
        };
    }, [supabase, createAuthResponse]);

    const login = useCallback(async (payload: LoginPayload) => {
        const { data, error } = await supabase.auth.signInWithPassword({
            email: payload.email.trim(),
            password: payload.password,
        });

        if (error) throw error;
        if (!data.session) {
            throw new Error("Não foi possível iniciar sessão: o servidor não devolveu uma sessão.");
        }

        const response = await createAuthResponse(data.session);
        setAuth(response);
        setIsReady(true);
        setSessionExpired(false);
        return response;
    }, [supabase, createAuthResponse]);

    const register = useCallback(async (payload: RegisterPayload) => {
        const requestedRole = payload.role || "STUDENT";
        const safeRole: UserRole = requestedRole === "TUTOR" || requestedRole === "PARENT"
            ? requestedRole
            : "STUDENT";

        const { error } = await supabase.auth.signUp({
            email: payload.email.trim(),
            password: payload.password,
            options: {
                emailRedirectTo: process.env.NEXT_PUBLIC_APP_URL
                    ? `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`
                    : undefined,
                data: {
                    name: payload.name.trim(),
                    role: safeRole,
                },
            },
        });

        if (error) throw error;
        return { ok: true as const };
    }, [supabase]);

    const logout = useCallback(async () => {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        sessionGeneration.current += 1;
        setAuth(null);
        setIsReady(true);
        setSessionExpired(false);
    }, [supabase]);

    const signIn = useCallback(
        async (email: string, password: string) => login({ email, password }),
        [login],
    );

    const signOut = useCallback(async () => {
        await logout();
    }, [logout]);

    const authValue = useMemo<AuthContextValue>(
        () => ({
            auth,
            login,
            signIn,
            register,
            logout,
            signOut,
            sessionExpired,
            isReady,
        }),
        [auth, login, signIn, register, logout, signOut, sessionExpired, isReady],
    );

    return <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>;
}
