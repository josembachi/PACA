import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("auth provider trusts the database profile for roles, not editable metadata", () => {
  const provider = read("src/providers/auth-provider.tsx");
  assert.match(provider, /from\("profiles"\)/);
  assert.match(provider, /select\("name, role, avatar_url"\)/);
  assert.match(provider, /VALID_ROLES\.has\(profile\?\.role/);
  assert.match(provider, /: "STUDENT"/);
  assert.doesNotMatch(provider, /user_metadata\.role/);
  assert.match(provider, /sessionGeneration/);
});

test("new-user trigger prevents client metadata from granting privileged roles", () => {
  const migration = read("supabase/migrations/20261220000000_harden_auth_profile_trigger.sql");
  assert.match(migration, /requested_role IN \('STUDENT', 'PARENT', 'TUTOR'\)/);
  assert.match(migration, /ELSE 'STUDENT'::public\."UserRole"/);
  assert.match(migration, /ON CONFLICT \(id\) DO NOTHING/);
  assert.doesNotMatch(migration, /EXCEPTION WHEN OTHERS/);
});

test("mobile database migration cannot elevate agency/admin or demote tutors", () => {
  const migration = read("supabase/migrations/20261211000000_mobile_production_database.sql");
  assert.doesNotMatch(migration, /WHEN 'AGENCY' THEN 'AGENCY'/);
  assert.doesNotMatch(migration, /UPDATE public\.profiles SET role = 'STUDENT'/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.handle_mobile_auth_user\(\) FROM anon, authenticated/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.handle_mobile_new_message\(\) FROM anon, authenticated/);
});

test("mobile app has no embedded demo account or hard-coded Google OAuth client", () => {
  const mobile = read("public/paca-mobile-v6.html");
  const assets = read("scripts/prepare-mobile-assets.mjs");
  assert.doesNotMatch(mobile, /2978@gmail\.com|PACA_DEFAULT_EMAIL/);
  assert.doesNotMatch(mobile, /279541118482-/);
  assert.match(mobile, /PACA_CONFIG\?\.googleWebClientId/);
  assert.match(mobile, /flowType: "pkce"/);
  assert.match(assets, /NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID/);
  assert.match(assets, /279541118482-813u9g1vbpm20ekg4siqgmsj1uijfuic/);
  assert.match(assets, /googleWebClientId/);
});

test("auth callback rejects external redirect targets", () => {
  const callback = read("src/app/auth/callback/route.ts");
  assert.match(callback, /!next\.startsWith\("\/\/"\)/);
  assert.match(callback, /!next\.includes/);
});

test("CI runs this npm project instead of stale pnpm monorepo commands", () => {
  const workflow = read(".github/workflows/ci.yml");
  assert.match(workflow, /npm ci/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run lint/);
  assert.match(workflow, /npm run build/);
  assert.doesNotMatch(workflow, /pnpm|Prisma generate|--filter api|--filter web/);
});
