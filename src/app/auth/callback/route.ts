import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get("code");
    const appOrigin = process.env.NEXT_PUBLIC_APP_URL || origin;
    // if "next" is in search params, use it as the redirection URL
    const next = searchParams.get("next") ?? "/dashboard";
    const safeNext = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\\\")\n        ? next\n        : "/dashboard";

    if (code) {
        const cookieStore = await cookies();
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    getAll() {
                        return cookieStore.getAll();
                    },
                    setAll(cookiesToSet) {
                        try {
                            cookiesToSet.forEach(({ name, value, options }) =>
                                cookieStore.set(name, value, options),
                            );
                        } catch {
                            // The `setAll` method was called from a Server Component.
                            // This can be ignored if you have middleware refreshing
                            // user sessions.
                        }
                    },
                },
            },
        );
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
            return NextResponse.redirect(new URL(safeNext, appOrigin).toString());
        }
    }

    // return the user to an error page with instructions
    return NextResponse.redirect(new URL(`/auth/login?error=auth-code-error`, appOrigin).toString());
}
