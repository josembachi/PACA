import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get("code");
    const appOrigin = process.env.NEXT_PUBLIC_APP_URL || origin;
    const next = searchParams.get("next") ?? "/dashboard";
    // Only allow relative paths on this application. Reject //host and backslash tricks.
    const safeNext = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
        ? next
        : "/dashboard";

    if (code) {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

        if (!supabaseUrl || !supabaseAnonKey) {
            return NextResponse.redirect(new URL("/auth/login?error=auth-not-configured", appOrigin));
        }

        const cookieStore = await cookies();
        const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) => {
                            cookieStore.set(name, value, options);
                        });
                    } catch {
                        // Cookie writes can be unavailable in a Server Component context.
                    }
                },
            },
        });

        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) {
            if (next.startsWith("com.paca.app://")) {
                const callbackUrl = new URL(next);
                if (data.session) {
                    callbackUrl.searchParams.set("access_token", data.session.access_token);
                    callbackUrl.searchParams.set("refresh_token", data.session.refresh_token);
                }
                return NextResponse.redirect(callbackUrl.toString());
            }

            return NextResponse.redirect(new URL(safeNext, appOrigin));
        }
    }

    return NextResponse.redirect(new URL("/auth/login?error=auth-code-error", appOrigin));
}
