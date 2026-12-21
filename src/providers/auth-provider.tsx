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
        let profile: { name: string | null; role: string | null; avatar_url: string | null } | null = null;
        try {
            const { data, error } = await supabase
                .from("profiles")
                .select("name, role, avatar_url")
                .eq("id", session.user.id)
                .maybeSingle();

            if (error) {
                console.error("Could not load PACA profile:", error.message);
            } else {
                profile = data;
            }
        } catch (error) {
            // A temporary profiles/network failure must not erase a valid Auth session.
            console.error("PACA profile lookup failed; using safe session fallback:", error);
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
        let active = true;
        let initialSessionResolved = false;

        const hydrateSession = (session: Session | null) => {
            const generation = ++sessionGeneration.current;

            if (!session) {
                setAuth(null);
                setSessionExpired(false);
                setIsReady(true);
                return;
            }

            setIsReady(false);
            // Keep Supabase auth callbacks synchronous. Profile loading runs after
            // the callback to avoid deadlocks in the auth client's internal lock.
            Promise.resolve().then(() => createAuthResponse(session)).then((response) => {
                if (!active || generation !== sessionGeneration.current) return;
                setAuth(response);
                setSessionExpired(false);
                setIsReady(true);
            }).catch((error: unknown) => {
                if (!active || generation !== sessionGeneration.current) return;
                console.error("PACA session hydration failed:", error);
                // Do not silently turn a valid Supabase session into a logged-out UI.
                setAuth(null);
                setIsReady(true);
            });
        };

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === "INITIAL_SESSION") initialSessionResolved = true;
            hydrateSession(session);
        });

        // Fallback for browser restores where the initial auth event is delayed.
        // The generation counter ensures a newer SIGNED_IN/SIGNED_OUT event wins.
        void supabase.auth.getSession().then(({ data, error }) => {
            if (!active || initialSessionResolved) return;
            if (error) {
                console.error("Could not restore PACA session:", error.message);
                setIsReady(true);
                return;
            }
            hydrateSession(data.session);
        }).catch((error: unknown) => {
            if (!active || initialSessionResolved) return;
            console.error("Could not restore PACA session:", error);
            setIsReady(true);
        });

        return () => {
            active = false;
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
