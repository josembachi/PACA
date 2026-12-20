import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const source = join(
  process.cwd(),
  "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
);
const destination = join(process.cwd(), "public/paca-supabase.js");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const googleWebClientId = process.env.NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID || "279541118482-813u9g1vbpm20ekg4siqgmsj1uijfuic.apps.googleusercontent.com";

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required to prepare the mobile app.",
  );
}

copyFileSync(source, destination);
writeFileSync(
  join(process.cwd(), "public/paca-config.js"),
  `window.PACA_CONFIG = ${JSON.stringify({ supabaseUrl, supabaseAnonKey, googleWebClientId })};\n`,
);
