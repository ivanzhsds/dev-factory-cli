import { access } from "node:fs/promises";
import path from "node:path";
import { confirmAction } from "../lib/confirm.js";
import { readProjectPackage } from "../lib/project.js";
import {
  captureProjectTool,
  checkProjectTool,
  runCommand,
  runProjectTool,
} from "../lib/process.js";
import { runProjectChecks } from "./claude.js";

const binary = "vercel";
const packageName = "vercel";
const variableNamePattern = /^[A-Z][A-Z0-9_]{0,99}$/;

export async function vercelStatus(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const available = (deps.checkTool ?? checkProjectTool)(binary, packageName, cwd);
  if (!available) {
    (deps.log ?? console.log)(
      "Vercel CLI is not installed. Run `devfactory vercel install` from the generated project.",
    );
    return { available: false, authenticated: false };
  }

  const identity = (deps.captureTool ?? captureProjectTool)(
    binary,
    packageName,
    ["whoami"],
    cwd,
  );
  const authenticated = identity.available && identity.status === 0;
  (deps.log ?? console.log)(
    authenticated
      ? "Vercel CLI is installed and authenticated."
      : "Vercel CLI is installed, but authentication is not available. Run `devfactory vercel login`.",
  );
  return { available: true, authenticated };
}

export async function installVercelCli(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await (deps.readPackage ?? readProjectPackage)(cwd);
  if (
    await (deps.confirm ?? confirmAction)(
      "Install the official Vercel CLI as a project dev dependency?",
      "install",
    )
  ) {
    (deps.run ?? runCommand)("npm", ["install", "--save-dev", "vercel"], cwd);
    (deps.log ?? console.log)("Vercel CLI installed in this project.");
    return true;
  }
  (deps.log ?? console.log)("Vercel CLI installation cancelled.");
  return false;
}

export async function vercelLogin(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  ensureVercelCli(deps, cwd);
  if (await (deps.confirm ?? confirmAction)("Start the official Vercel login flow?", "login")) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["login"], cwd);
    (deps.log ?? console.log)("Vercel login command completed.");
    return true;
  }
  (deps.log ?? console.log)("Vercel login cancelled.");
  return false;
}

export async function linkVercelProject(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await ensureVercelAuthenticated(deps, cwd);
  await (deps.readPackage ?? readProjectPackage)(cwd);
  if (
    await (deps.confirm ?? confirmAction)(
      "Start `vercel link`? The official CLI may offer to create a hosted project; review the account, plan, and any charges in its prompts.",
      "link",
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["link"], cwd);
    (deps.log ?? console.log)("Vercel link command completed. Verify the selected project.");
    return true;
  }
  (deps.log ?? console.log)("Vercel link cancelled.");
  return false;
}

export async function addVercelEnvironmentVariable(name, deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  if (
    !variableNamePattern.test(name ?? "") ||
    (/^VITE_/i.test(name) && /SERVICE_ROLE|SECRET|TOKEN|PASSWORD|PRIVATE_KEY/i.test(name))
  ) {
    throw new Error(
      "Use a valid uppercase variable name. Never expose a secret or service-role key through a VITE_* variable.",
    );
  }
  await ensureVercelAuthenticated(deps, cwd);
  await requireVercelLink(cwd);

  if (
    await (deps.confirm ?? confirmAction)(
      `Add environment variable ${name} to the linked Vercel project? Its value will be entered only in the official CLI prompt.`,
      "save",
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["env", "add", name], cwd);
    (deps.log ?? console.log)(`Vercel prompted for and saved ${name}; DevFactory did not read or store its value.`);
    return true;
  }
  (deps.log ?? console.log)("Vercel environment-variable setup cancelled.");
  return false;
}

export async function buildForVercel(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await runProjectChecks(cwd, deps);
  (deps.log ?? console.log)("Tests and production build completed locally. No deployment was started.");
}

export async function deployToVercel(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  await ensureVercelAuthenticated(deps, cwd);
  await requireVercelLink(cwd);
  await runProjectChecks(cwd, deps);

  if (
    await (deps.confirm ?? confirmAction)(
      "Deploy this tested project to Vercel production? This publishes the current project.",
      "deploy",
    )
  ) {
    (deps.runTool ?? runProjectTool)(binary, packageName, ["deploy", "--prod"], cwd);
    (deps.log ?? console.log)("Vercel production deployment command completed. Verify its URL and status in Vercel.");
    return true;
  }
  (deps.log ?? console.log)("Vercel deployment cancelled.");
  return false;
}

async function ensureVercelAuthenticated(deps, cwd) {
  const status = await vercelStatus({ ...deps, cwd, log: () => {} });
  if (!status.available) {
    throw new Error("Vercel CLI is not installed. Run `devfactory vercel install` first.");
  }
  if (!status.authenticated) {
    throw new Error("Vercel CLI is not authenticated. Run `devfactory vercel login` and retry.");
  }
}

async function requireVercelLink(cwd) {
  try {
    await access(path.join(cwd, ".vercel", "project.json"));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("This project is not linked to Vercel. Run `devfactory vercel link` first.");
    }
    throw error;
  }
}

function ensureVercelCli(deps, cwd) {
  if (!(deps.checkTool ?? checkProjectTool)(binary, packageName, cwd)) {
    throw new Error("Vercel CLI is not installed. Run `devfactory vercel install` first.");
  }
}
