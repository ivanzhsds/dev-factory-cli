import path from "node:path";
import { createProject } from "./commands/create.js";
import { parseCreateOptions, usage } from "./lib/arguments.js";
import {
  copilotStatus,
  prepareCopilotProject,
  runCopilotPrompt,
} from "./integrations/copilot.js";
import {
  claudeLogin,
  claudeStatus,
  installClaudeCode,
  runClaudeStage,
} from "./integrations/claude.js";
import { githubStatus, publishToGitHub } from "./integrations/github.js";
import {
  createSupabaseMigration,
  createSupabaseProject,
  configureSupabaseEnvironment,
  designSupabaseSchema,
  installSupabaseCli,
  linkSupabaseProject,
  pushSupabaseMigrations,
  supabaseLogin,
  supabaseStatus,
} from "./integrations/supabase.js";
import {
  addVercelEnvironmentVariable,
  buildForVercel,
  deployToVercel,
  installVercelCli,
  linkVercelProject,
  vercelLogin,
  vercelStatus,
} from "./integrations/vercel.js";
import { runWorkflow } from "./integrations/workflow.js";

export async function run(argv = process.argv.slice(2), deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const [command, ...args] = argv;

  if (!command || command === "--help" || command === "-h") {
    console.log(usage);
    return;
  }

  if (command === "create") {
    const options = parseCreateOptions(args);
    if (options.help) {
      console.log(usage);
      return;
    }
    if (options.workflow && !options.install) {
      throw new Error("The --workflow option requires dependency installation. Remove --skip-install, then run `devfactory workflow` after npm install.");
    }

    const project = await createProject(options);
    console.log(`\nProject created at ${project.path}`);
    if (project.installSkipped) {
      console.log("Run `npm install` in the project directory to install dependencies.");
    }
    if (project.gitSkipped) {
      console.log("Run `git init` in the project directory to initialize Git.");
    }
    console.log("Next: configure .env.local and review docs/PROJECT_SPEC.md.");
    if (options.workflow) {
      await runWorkflow(undefined, "", { cwd: project.path });
    }
    return;
  }

  if (args[0] === "--help" || args[0] === "-h") {
    console.log(usage);
    return;
  }

  await runIntegrationCommand(command, args[0], args.slice(1), {
    ...deps,
    cwd,
  });
}

export async function runIntegrationCommand(provider, action, args = [], deps = {}) {
  if (provider === "workflow") {
    const { stages, context } = parseWorkflowOptions(action ? [action, ...args] : args);
    await runWorkflow(stages, context);
    return;
  }

  if (provider === "copilot") {
    if (action === "status") return copilotStatus();
    if (action === "prepare") return prepareCopilotProject();
    if (action === "run") {
      const { cwd, prompt } = parseCopilotRunOptions(
        args,
        deps.cwd ?? deps.copilot?.cwd ?? process.cwd(),
      );
      return runCopilotPrompt(prompt, { ...deps.copilot, cwd });
    }
  }

  if (provider === "supabase") {
    if (action === "status") return supabaseStatus();
    if (action === "install") return installSupabaseCli();
    if (action === "login") return supabaseLogin();
    if (action === "env") return configureSupabaseEnvironment();
    if (action === "link") return linkSupabaseProject(args[0]);
    if (action === "create") return createSupabaseProject(args[0]);
    if (action === "migration") return createSupabaseMigration(args[0]);
    if (action === "design") return designSupabaseSchema();
    if (action === "push") return pushSupabaseMigrations();
  }

  if (provider === "claude") {
    if (action === "status") return claudeStatus();
    if (action === "install") return installClaudeCode();
    if (action === "login") return claudeLogin();
    return runClaudeStage(action, args.join(" "));
  }

  if (provider === "github") {
    if (action === "status") return githubStatus();
    if (action === "publish") return publishToGitHub(parsePublishOptions(args));
  }

  if (provider === "vercel") {
    if (action === "status") return vercelStatus();
    if (action === "install") return installVercelCli();
    if (action === "login") return vercelLogin();
    if (action === "link") return linkVercelProject();
    if (action === "env") return addVercelEnvironmentVariable(args[0]);
    if (action === "build") return buildForVercel();
    if (action === "deploy") return deployToVercel();
  }

  throw new Error(`Unknown command "${provider}${action ? ` ${action}` : ""}".\n\n${usage}`);
}

function parseCopilotRunOptions(args, defaultCwd) {
  let cwd = path.resolve(defaultCwd);
  let cwdProvided = false;
  const prompt = [];

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== "--cwd") {
      prompt.push(args[index]);
      continue;
    }
    if (cwdProvided) {
      throw new Error("The --cwd option can only be provided once.");
    }

    const directory = args[index + 1];
    if (!directory || directory.startsWith("-")) {
      throw new Error("--cwd requires a directory path.");
    }
    cwd = path.resolve(defaultCwd, directory);
    cwdProvided = true;
    index += 1;
  }

  return { cwd, prompt: prompt.join(" ") };
}

function parseWorkflowOptions(args) {
  const stages = [];
  let context = "";
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--stage") {
      const stage = args[index + 1];
      if (!stage || stage.startsWith("-")) {
        throw new Error("--stage requires a stage name.");
      }
      stages.push(stage);
      index += 1;
    } else if (argument === "--context") {
      context = args[index + 1] ?? "";
      if (!context || context.startsWith("--")) {
        throw new Error("--context requires a bug description or additional context.");
      }
      index += 1;
    } else {
      throw new Error(`Unknown workflow option "${argument}".`);
    }
  }
  return { stages: stages.length ? stages : undefined, context };
}

function parsePublishOptions(args) {
  const options = { visibility: "private" };
  for (const argument of args) {
    if (argument === "--public") {
      options.visibility = "public";
    } else if (argument === "--private") {
      options.visibility = "private";
    } else if (argument === "--internal") {
      options.visibility = "internal";
    } else if (argument.startsWith("-")) {
      throw new Error(`Unknown GitHub publish option "${argument}".`);
    } else if (!options.name) {
      options.name = argument;
    } else {
      throw new Error(`Unexpected GitHub publish argument "${argument}".`);
    }
  }
  return options;
}
