import { access, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline/promises";
import { confirmAction } from "../lib/confirm.js";
import { requireProjectFile } from "../lib/project.js";
import {
  captureProjectTool,
  checkProjectTool,
  runCommand,
  runProjectTool,
} from "../lib/process.js";
import { prepareSupabaseDesign } from "./copilot.js";

const binary = "supabase";
const packageName = "supabase";
const projectNamePattern = /^[a-z0-9][a-z0-9-]{0,62}$/;
const migrationNamePattern = /^[a-z0-9][a-z0-9_-]{0,62}$/;

export async function supabaseStatus(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const available = (deps.checkTool ?? checkProjectTool)(binary, packageName, cwd);
  if (!available) {
    (deps.log ?? console.log)(
      "Supabase CLI is not installed. Run `devfactory supabase install` from the generated project.",
    );
    return { available: false, authenticated: false };
  }

  const result = (deps.captureTool ?? captureProjectTool)(
    binary,
    packageName,
    ["projects", "list", "--output", "json"],
    cwd,
  );
  const authenticated = result.available && result.status === 0;
  (deps.log ?? console.log)(
    authenticated
      ? "Supabase CLI is installed and authenticated; project listing succeeded."
      : "Supabase CLI is installed, but authentication/connectivity could not be verified. Run `devfactory supabase login` and retry.",
  );
  return { available: true, authenticated };
}

export async function installSupabaseCli(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await requireProjectFile(cwd, "package.json");
  if (await (deps.confirm ?? confirmAction)("Install the official Supabase CLI as a project dev dependency?", "install")) {
    (deps.run ?? runCommand)("npm", ["install", "--save-dev", "supabase"], cwd);
    (deps.log ?? console.log)("Supabase CLI installed in this project.");
    return true;
  }
  (deps.log ?? console.log)("Supabase CLI installation cancelled.");
  return false;
}

export async function supabaseLogin(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  ensureSupabaseCli(deps, cwd);
  if (
    await (deps.confirm ?? confirmAction)(
      "Start Supabase login? If no OS keyring is available, the official CLI may store its token in ~/.supabase/access-token as plain text.",
      "login",
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["login"], cwd);
    (deps.log ?? console.log)(
      "Supabase login command completed. The official CLI manages its credentials outside this repository.",
    );
    return true;
  }
  (deps.log ?? console.log)("Supabase login cancelled.");
  return false;
}

export async function linkSupabaseProject(projectRef, deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  ensureProjectRef(projectRef);
  await ensureSupabaseAuthenticated(deps, cwd);
  await requireProjectFile(cwd, "supabase/config.toml", "a Supabase project configuration");

  if (
    await (deps.confirm ?? confirmAction)(
      `Link this directory to Supabase project ${projectRef}? The official CLI may request the database password interactively.`,
      "link",
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["link", projectRef], cwd);
    (deps.log ?? console.log)(`Supabase project ${projectRef} linked.`);
    return true;
  }
  (deps.log ?? console.log)("Supabase link cancelled.");
  return false;
}

export async function createSupabaseProject(name, deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  if (!name || !projectNamePattern.test(name)) {
    throw new Error("Supabase project name must be a lowercase slug using letters, numbers, and hyphens.");
  }
  await ensureSupabaseAuthenticated(deps, cwd);

  if (
    await (deps.confirm ?? confirmAction)(
      `Create hosted Supabase project "${name}"? Review organization, region, compute size, plan, and any possible charges in the official CLI prompts.`,
      "create",
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["projects", "create", name], cwd);
    (deps.log ?? console.log)("Supabase project creation command completed.");
    return true;
  }
  (deps.log ?? console.log)("Supabase project creation cancelled.");
  return false;
}

export async function createSupabaseMigration(name, deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  if (!name || !migrationNamePattern.test(name)) {
    throw new Error("Migration name must be a lowercase slug using letters, numbers, underscores, and hyphens.");
  }
  ensureSupabaseCli(deps, cwd);
  await requireProjectFile(cwd, "supabase/config.toml", "a Supabase project configuration");
  (deps.runTool ?? runProjectTool)(binary, packageName, ["migration", "new", name], cwd);
  (deps.log ?? console.log)(`Created Supabase migration "${name}". Review its SQL and RLS policies before applying it.`);
}

export async function configureSupabaseEnvironment(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await requireProjectFile(cwd, ".gitignore", "a .gitignore that excludes local environment files");
  await requireEnvFilesIgnored(path.join(cwd, ".gitignore"));
  const envPath = path.join(cwd, ".env.local");
  try {
    await access(envPath);
    throw new Error(".env.local already exists. Edit it manually; DevFactory will not overwrite local environment values.");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  const ask = deps.ask ?? askPublicValue;
  const url = await ask("Supabase project URL (public): ");
  const key = await ask("Supabase publishable/anon key (public; never service_role): ");
  validatePublicProjectUrl(url);
  validatePublicKey(key);

  await (deps.write ?? writeFile)(
    envPath,
    `VITE_SUPABASE_URL=${JSON.stringify(url)}\nVITE_SUPABASE_ANON_KEY=${JSON.stringify(key)}\n`,
    { encoding: "utf8", mode: 0o600, flag: "wx" },
  );
  (deps.log ?? console.log)("Created ignored .env.local with public Supabase configuration. No secret key was accepted.");
}

export async function designSupabaseSchema(deps = {}) {
  return prepareSupabaseDesign(deps);
}

export async function pushSupabaseMigrations(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await ensureSupabaseAuthenticated(deps, cwd);
  await requireProjectFile(cwd, "supabase/config.toml", "a Supabase project configuration");
  const migrationsPath = path.join(cwd, "supabase/migrations");
  const entries = await readdir(migrationsPath, { withFileTypes: true });
  const migrations = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".sql"));
  if (migrations.length === 0) {
    throw new Error("No SQL migrations found. Create and review migrations before pushing.");
  }

  const destructive = await migrationsContainDestructiveSql(migrationsPath, migrations);
  const approvalPhrase = destructive ? "apply-destructive" : "apply";
  const warning = destructive
    ? "Destructive SQL patterns were detected."
    : "This will apply migrations to the linked hosted project.";
  if (
    await (deps.confirm ?? confirmAction)(
      `${warning} Review every migration and confirm the linked project before proceeding.`,
      approvalPhrase,
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["db", "push"], cwd);
    (deps.log ?? console.log)("Supabase db push completed. Verify the target and migration status in the official CLI.");
    return true;
  }
  (deps.log ?? console.log)("Supabase migration push cancelled.");
  return false;
}

function ensureProjectRef(projectRef) {
  if (!/^[a-z0-9]{20}$/.test(projectRef ?? "")) {
    throw new Error("Provide a 20-character lowercase Supabase project reference.");
  }
}

async function askPublicValue(question) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Supabase environment setup requires an interactive terminal.");
  }
  const terminal = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return (await terminal.question(question)).trim();
  } finally {
    terminal.close();
  }
}

async function requireEnvFilesIgnored(gitignorePath) {
  const lines = (await readFile(gitignorePath, "utf8"))
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  if (
    !lines.some((line) => line === ".env*" || line === "/.env*") ||
    lines.some((line) => line.startsWith("!") && line !== "!.env.example")
  ) {
    throw new Error(".gitignore must exclude .env* files and only allow .env.example before writing .env.local.");
  }
}

function validatePublicProjectUrl(value) {
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error("Supabase project URL contains invalid control characters.");
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid Supabase project URL.");
  }
  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
  if ((!isLocal && url.protocol !== "https:") || (isLocal && !["http:", "https:"].includes(url.protocol))) {
    throw new Error("Use an HTTPS Supabase URL (HTTP is allowed only for a local development server).");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("Supabase URL must not contain credentials, query parameters, or a fragment.");
  }
}

function validatePublicKey(value) {
  if (/^sb_secret_/i.test(value)) {
    throw new Error("A Supabase secret/service-role key is not allowed in frontend environment variables.");
  }
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) {
    return;
  }
  const parts = value.split(".");
  if (parts.length === 3 && /^eyJ[A-Za-z0-9_-]+$/.test(parts[0])) {
    let payload;
    try {
      payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    } catch {
      throw new Error("Supabase JWT key is malformed.");
    }
    if (payload.role === "anon") {
      return;
    }
    if (payload.role === "service_role") {
      throw new Error("A Supabase service-role key is not allowed in frontend environment variables.");
    }
  }
  throw new Error("Key must be a Supabase publishable key or an anon JWT; service_role keys are forbidden.");
}

function ensureSupabaseCli(deps, cwd) {
  if (!(deps.checkTool ?? checkProjectTool)(binary, packageName, cwd)) {
    throw new Error(
      "Supabase CLI is not installed. Run `devfactory supabase install` in this project, or install the official CLI for your operating system.",
    );
  }
}

async function ensureSupabaseAuthenticated(deps, cwd) {
  const status = await supabaseStatus({ ...deps, cwd, log: () => {} });
  if (!status.available) {
    throw new Error("Supabase CLI is not installed. Run `devfactory supabase install` first.");
  }
  if (!status.authenticated) {
    throw new Error("Supabase authentication/connectivity is unavailable. Run `devfactory supabase login` and retry.");
  }
}

async function migrationsContainDestructiveSql(directory, migrations) {
  for (const migration of migrations) {
    const sql = (await readFile(path.join(directory, migration.name), "utf8"))
      .replace(/--[^\n]*/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    if (
      /\bDROP\s+(?:TABLE|SCHEMA|DATABASE|TYPE|FUNCTION|POLICY|TRIGGER|INDEX)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bALTER\s+TABLE\b[\s\S]*?\bDROP\b/i.test(
        sql,
      )
    ) {
      return true;
    }
  }
  return false;
}
