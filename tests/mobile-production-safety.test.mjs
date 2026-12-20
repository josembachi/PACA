import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const mobilePath = path.join(process.cwd(), "public/paca-mobile-v6.html");
const mobile = fs.readFileSync(mobilePath, "utf8");

test("mobile production view does not seed demo account data", () => {
  assert.match(mobile, /available:\s*null/);
  assert.match(mobile, /escrow:\s*null/);
  assert.match(mobile, /earned:\s*null/);
  assert.match(mobile, /transactions:\s*\[\]/);
  assert.match(mobile, /publications:\s*\[\]/);
  assert.match(mobile, /threads:\s*\[\]/);
  assert.match(mobile, /activities:\s*\[\]/);
  assert.match(mobile, /schedule:\s*\[\]/);
  assert.match(mobile, /PGRST205/);
});

test("mobile payment and publication actions cannot report fake success", () => {
  assert.match(mobile, /function applyWalletAction\(\)\s*\{\s*showProductionUnavailable\(\);\s*\}/);
  assert.match(mobile, /function releaseEscrow\(\)\s*\{\s*showProductionUnavailable\(\);\s*\}/);
  assert.match(mobile, /rpc\("create_free_course"/);
  assert.doesNotMatch(mobile, /state\.wallet\.(?:available|escrow|earned)\s*[+\-]=/);
  assert.doesNotMatch(mobile, /Carteira PACA atualizada|Publicado no PACA com sucesso|Saldo cativo libertado/);
  assert.match(mobile, /function openCall\(id, customTitle\)\s*\{\s*showToast\("Chamadas ao vivo ainda não estão configuradas\./);
  assert.match(mobile, /Mic indisponível/);
  assert.match(mobile, /Câmara indisponível/);
  assert.doesNotMatch(mobile, /Áudio e vídeo ativos|Ligação encriptada|Participação ativa na turma/);
});

test("mobile runtime dependencies are bundled instead of loaded from a CDN", () => {
  assert.match(mobile, /href="\/paca-mobile-v6\.css"/);
  assert.match(mobile, /src="\/paca-config\.js"/);
  assert.match(mobile, /src="\/paca-supabase\.js"/);
  assert.doesNotMatch(mobile, /cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com/);
  assert.doesNotMatch(mobile, /dwspsebcawhlzefulzco\.supabase\.co|sb_publishable_/);
});

test("free explanations are searched from Supabase and rendered as text", () => {
  assert.match(mobile, /rpc\("search_free_explanations"/);
  assert.match(mobile, /function openFreeExplanation\(id\)/);
  assert.match(mobile, /escapeHTML\(explanation\.content\)/);
  assert.match(mobile, /sem cartão/);
  assert.match(mobile, /rpc\("create_free_course"/);
  assert.match(mobile, /rpc\("enroll_in_free_course"/);
});

test("authenticated mobile features persist through database operations", () => {
  assert.match(mobile, /from\("study_sessions"\)\s*\.insert/);
  assert.match(mobile, /from\("messages"\)\.insert/);
  assert.match(mobile, /rpc\("mark_mobile_conversation_read"/);
  assert.match(mobile, /from\("notifications"\)/);
  assert.match(mobile, /from\("conversation_participants"\)/);
});

test("database migration seeds free lessons and keeps payment operations disabled", () => {
  const migration = fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/20261211000000_mobile_production_database.sql"),
    "utf8",
  );
  const coreMigration = fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/00000000000000_paca_core_schema.sql"),
    "utf8",
  );
  assert.match(coreMigration, /CREATE TABLE IF NOT EXISTS public\.profiles/);
  assert.match(coreMigration, /CREATE TABLE IF NOT EXISTS public\.payments/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.free_explanations/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.search_free_explanations/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.create_free_course/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.enroll_in_free_course/);
  assert.match(migration, /mobile_lessons_read_allowed_content/);
  assert.match(migration, /c\.price = 0/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.upsert_mobile_tutor_profile/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.deactivate_mobile_tutor_profile/);
  assert.match(migration, /p\.role::text = 'TUTOR' AND p\.is_verified/);
  assert.match(migration, /A tutor account is required to manage a tutor profile/);
  assert.doesNotMatch(migration, /UPDATE public\.profiles SET role = 'TUTOR'/);
  assert.doesNotMatch(migration, /INSERT INTO public\.payments/);
  assert.match(mobile, /function applyWalletAction\(\)\s*\{\s*showProductionUnavailable\(\);\s*\}/);
});

test("tutor profile updates use authenticated database functions", () => {
  const service = fs.readFileSync(
    path.join(process.cwd(), "src/services/profileService.ts"),
    "utf8",
  );
  const tutorProfilePage = fs.readFileSync(
    path.join(process.cwd(), "src/app/tutor/profile/page.tsx"),
    "utf8",
  );
  const tutorSearchPage = fs.readFileSync(
    path.join(process.cwd(), "src/app/tutors/search/page.tsx"),
    "utf8",
  );

  assert.match(service, /rpc\("upsert_mobile_tutor_profile"/);
  assert.match(service, /rpc\("deactivate_mobile_tutor_profile"/);
  assert.match(tutorProfilePage, /rpc\("upsert_mobile_tutor_profile"/);
  assert.doesNotMatch(tutorProfilePage, /\.from\("tutor_profiles"\)\s*\.upsert/);
  assert.match(tutorSearchPage, /profiles\s*\(\s*name\s*\)/);
  assert.doesNotMatch(tutorSearchPage, /full_name/);
});
