import { confirmAction } from "../lib/confirm.js";
import {
  readProjectPackage,
  requireGeneratedProject,
  requireProjectFile,
} from "../lib/project.js";
import { captureCommand, runCommand } from "../lib/process.js";

const stages = {
  init: `Inspect this project and initialize the Claude Code workflow using its existing CLAUDE.md, .claude/agents/, and .claude/skills/. Report missing project instructions or unsafe assumptions. Do not change files unless the user approves changes through Claude Code's normal permission prompts.`,
  plan: `Read docs/PROJECT_SPEC.md and the existing implementation. Create or update docs/PLAN.md with a phased technical plan, acceptance criteria, data entities and access rules justified by the requirements, risks, and open questions. Do not implement application features or apply database changes.`,
  develop: `Read docs/PROJECT_SPEC.md and the approved docs/PLAN.md. Implement the agreed application features in focused steps, add or update tests, and run npm test and npm run build. Do not publish, create hosted resources, or apply database migrations.`,
  integrate: `Analyze the actual requirements and current code before adding integrations. Propose only a data model and authentication behavior justified by the requirements. Add reviewed SQL migrations with RLS enabled and least-privilege policies for every user-data table. Explain assumptions and risks. Never apply migrations or change hosted resources.`,
  review: `Review the current changes for correctness, security, secret exposure, missing RLS, accessibility, and missing tests. Do not edit files. Report only actionable findings with paths and line references; do not claim tests passed unless you run and inspect them.`,
  "prepare-deploy": `Prepare a deployment-readiness report. Inspect build/test status, Vercel configuration, environment-variable names, and database migration/RLS readiness. Do not set or reveal credentials, create resources, or deploy.`,
  fix: "Investigate the user's reported bug, explain the root cause, make a focused fix, and run tests and the production build. Do not publish, create hosted resources, or apply database migrations.",
};

export async function claudeStatus(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const capture = deps.capture ?? captureCommand;
  const version = capture("claude", ["--version"], cwd);

  if (!version.available || version.status !== 0) {
    (deps.log ?? console.log)(
      "Claude Code is not installed. Run `devfactory claude install`, then authenticate with `claude auth login`.",
    );
    return { available: false, authenticated: false };
  }

  const auth = capture("claude", ["auth", "status"], cwd);
  const authenticated = auth.available && auth.status === 0;
  (deps.log ?? console.log)(
    authenticated
      ? "Claude Code is installed and authenticated."
      : "Claude Code is installed, but authentication is not available. Run `claude auth login`.",
  );
  return { available: true, authenticated };
}

export async function installClaudeCode(deps = {}) {
  if (
    await (deps.confirm ?? confirmAction)(
      "Install the official Claude Code CLI globally from the Anthropic npm package?",
      "install",
    )
  ) {
    (deps.run ?? runCommand)("npm", ["install", "--global", "@anthropic-ai/claude-code"]);
    (deps.log ?? console.log)("Claude Code CLI installed. Authenticate with `claude auth login`.");
    return true;
  }
  (deps.log ?? console.log)("Claude Code installation cancelled.");
  return false;
}

export async function claudeLogin(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const capture = deps.capture ?? captureCommand;
  const installed = capture("claude", ["--version"], cwd);
  if (!installed.available || installed.status !== 0) {
    throw new Error("Claude Code is not installed. Run `devfactory claude install` first.");
  }

  if (await (deps.confirm ?? confirmAction)("Start the official Claude Code login flow?", "login")) {
    (deps.run ?? runCommand)("claude", ["auth", "login"], cwd);
    (deps.log ?? console.log)("Claude Code login command completed.");
    return true;
  }
  (deps.log ?? console.log)("Claude Code login cancelled.");
  return false;
}

export async function runClaudeStage(stage, extraPrompt = "", deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  if (!stages[stage]) {
    throw new Error(`Unknown Claude stage "${stage}". Available stages: ${Object.keys(stages).join(", ")}.`);
  }
  const status = await claudeStatus({ ...deps, cwd, log: () => {} });
  if (!status.available) {
    throw new Error("Claude Code is not installed. Run `devfactory claude install` first.");
  }
  if (!status.authenticated) {
    throw new Error("Claude Code is not authenticated. Run `devfactory claude login` and retry.");
  }
  await requireGeneratedProject(cwd);
  if (stage === "develop" || stage === "integrate") {
    await requireProjectFile(cwd, "docs/PLAN.md", "an approved docs/PLAN.md; run `devfactory claude plan` first");
  }
  if (stage === "fix" && !extraPrompt.trim()) {
    throw new Error("The fix stage requires a bug description after the stage name.");
  }

  const prompt = [
    `You are executing the DevFactory "${stage}" stage.`,
    stages[stage] ?? `Investigate and fix this reported bug: ${extraPrompt}`,
    "Follow CLAUDE.md and docs/SECURITY.md. Ask for clarification instead of guessing about sensitive access rules. Do not bypass Claude Code permission prompts.",
    extraPrompt ? `Additional user context: ${extraPrompt}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  if (
    !(await (deps.confirm ?? confirmAction)(
      `Launch Claude Code interactively for the "${stage}" stage? Claude may request permission before editing files.`,
      "run",
    ))
  ) {
    (deps.log ?? console.log)(`Claude Code ${stage} stage cancelled.`);
    return false;
  }

  (deps.run ?? runCommand)("claude", [prompt], cwd);
  (deps.log ?? console.log)(
    `Claude Code exited successfully for "${stage}". Inspect the changes and Claude's report; this status alone does not verify the work.`,
  );

  if (["develop", "integrate", "fix"].includes(stage)) {
    await runProjectChecks(cwd, deps);
  }
  return true;
}

export async function runProjectChecks(cwd = process.cwd(), deps = {}) {
  const pkg = await (deps.readPackage ?? readProjectPackage)(cwd);
  const scripts = pkg.scripts ?? {};
  const run = deps.run ?? runCommand;

  if (!scripts.test) {
    throw new Error("No test script is defined in package.json. Add a test suite before continuing.");
  }
  run("npm", ["test"], cwd);
  if (scripts.build) {
    run("npm", ["run", "build"], cwd);
  } else {
    throw new Error("No build script is defined in package.json.");
  }
}

export function getClaudeStages() {
  return Object.keys(stages);
}
