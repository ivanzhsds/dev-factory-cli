import assert from "node:assert/strict";
import {
  access,
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { runClaudeStage } from "../src/integrations/claude.js";
import { run } from "../src/cli.js";
import {
  copilotStatus,
  prepareCopilotProject,
  prepareSupabaseDesign,
  runCopilotPrompt,
} from "../src/integrations/copilot.js";
import { runIntegrationCommand } from "../src/cli.js";
import { assertSafeStagedFiles, publishToGitHub } from "../src/integrations/github.js";
import {
  configureSupabaseEnvironment,
  createSupabaseProject,
  pushSupabaseMigrations,
} from "../src/integrations/supabase.js";
import {
  addVercelEnvironmentVariable,
  deployToVercel,
} from "../src/integrations/vercel.js";
import { runWorkflow } from "../src/integrations/workflow.js";

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

async function makeWorkspace() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "devfactory-integrations-"));
  temporaryDirectories.push(directory);
  return directory;
}

test("hosted Supabase project creation requires auth and explicit approval", async () => {
  const calls = [];
  const result = await createSupabaseProject("my-new-project", {
    cwd: process.cwd(),
    checkTool: () => true,
    captureTool: () => ({ available: true, status: 0, stdout: "[]", stderr: "" }),
    confirm: async (message, phrase) => {
      calls.push({ message, phrase });
      return false;
    },
    runTool: () => assert.fail("Supabase project creation must not run after refusal"),
    log: () => {},
  });

  assert.equal(result, false);
  assert.equal(calls[0].phrase, "create");
  assert.match(calls[0].message, /possible charges/);
});

test("destructive Supabase migrations require a distinct approval phrase", async () => {
  const cwd = await makeWorkspace();
  await mkdir(path.join(cwd, "supabase", "migrations"), { recursive: true });
  await writeFile(path.join(cwd, "supabase", "config.toml"), 'project_id = "test"\n');
  await writeFile(
    path.join(cwd, "supabase", "migrations", "0001_drop.sql"),
    "drop table public.accounts;\n",
  );
  let requiredPhrase;
  let pushed = false;

  const result = await pushSupabaseMigrations({
    cwd,
    checkTool: () => true,
    captureTool: () => ({ available: true, status: 0, stdout: "[]", stderr: "" }),
    confirm: async (_message, phrase) => {
      requiredPhrase = phrase;
      return false;
    },
    runTool: () => {
      pushed = true;
    },
    log: () => {},
  });

  assert.equal(result, false);
  assert.equal(requiredPhrase, "apply-destructive");
  assert.equal(pushed, false);
});

test("Supabase env setup writes only public keys to an ignored mode-0600 file", async () => {
  const cwd = await makeWorkspace();
  await writeFile(path.join(cwd, ".gitignore"), ".env*\n!.env.example\n");
  const projectUrl = "https://abcdefghijklmnopqrst.supabase.co";
  const publishableKey = "sb_publishable_publicvalue123456";
  const answers = [projectUrl, publishableKey];
  const logs = [];

  await configureSupabaseEnvironment({
    cwd,
    ask: async () => answers.shift(),
    log: (message) => logs.push(message),
  });

  const envFile = path.join(cwd, ".env.local");
  const contents = await readFile(envFile, "utf8");
  const permissions = (await stat(envFile)).mode & 0o777;
  assert.match(contents, /VITE_SUPABASE_URL="https:\/\/abcdefghijklmnopqrst\.supabase\.co"/);
  assert.match(contents, /VITE_SUPABASE_ANON_KEY="sb_publishable_publicvalue123456"/);
  assert.equal(permissions, 0o600);
  assert.equal(logs.some((message) => message.includes(projectUrl) || message.includes(publishableKey)), false);
});

test("Supabase env setup rejects service-role credentials without writing", async () => {
  const cwd = await makeWorkspace();
  await writeFile(path.join(cwd, ".gitignore"), ".env*\n!.env.example\n");
  const values = [
    "https://abcdefghijklmnopqrst.supabase.co",
    "sb_secret_thismustneverbeusedinthefrontend",
  ];

  await assert.rejects(
    configureSupabaseEnvironment({
      cwd,
      ask: async () => values.shift(),
      log: () => {},
    }),
    /service-role key is not allowed/,
  );
  await assert.rejects(
    access(path.join(cwd, ".env.local")),
    { code: "ENOENT" },
  );
});

test("GitHub refusal prevents staging, commit, repository creation, and push", async () => {
  const cwd = await makeWorkspace();
  const commands = [];
  const capture = (command, args) => {
    if (command === "gh" && args[0] === "--version") {
      return { available: true, status: 0, stdout: "gh 2", stderr: "" };
    }
    if (command === "gh" && args[0] === "auth") {
      return { available: true, status: 0, stdout: "", stderr: "" };
    }
    if (command === "git" && args[0] === "rev-parse") {
      return { available: true, status: 0, stdout: `${cwd}\n`, stderr: "" };
    }
    if (command === "git" && args[0] === "diff") {
      return { available: true, status: 0, stdout: "", stderr: "" };
    }
    if (command === "git" && args[0] === "remote") {
      return { available: true, status: 2, stdout: "", stderr: "" };
    }
    return assert.fail(`Unexpected command: ${command} ${args.join(" ")}`);
  };

  const result = await publishToGitHub(
    { name: "private-app", visibility: "private" },
    {
      cwd,
      capture,
      readPackage: async () => ({ name: "private-app" }),
      confirm: async () => false,
      run: (command, args) => commands.push([command, args]),
      log: () => {},
    },
  );

  assert.equal(result, false);
  assert.deepEqual(commands, []);
});

test("GitHub publication rejects credential-bearing origin URLs before prompting", async () => {
  const cwd = await makeWorkspace();
  const fakeToken = ["ghp", "abcdefghijklmnopqrstuvwxyz0123456789"].join("_");
  let prompted = false;
  const capture = (command, args) => {
    if (command === "gh" && args[0] === "--version") {
      return { available: true, status: 0, stdout: "gh 2", stderr: "" };
    }
    if (command === "gh" && args[0] === "auth") {
      return { available: true, status: 0, stdout: "", stderr: "" };
    }
    if (command === "git" && args[0] === "rev-parse") {
      return { available: true, status: 0, stdout: `${cwd}\n`, stderr: "" };
    }
    if (command === "git" && args[0] === "diff") {
      return { available: true, status: 0, stdout: "", stderr: "" };
    }
    if (command === "git" && args[0] === "remote") {
      return {
        available: true,
        status: 0,
        stdout: `https://user:${fakeToken}@github.com/org/repo.git\n`,
        stderr: "",
      };
    }
    return assert.fail(`Unexpected command: ${command} ${args.join(" ")}`);
  };

  await assert.rejects(
    publishToGitHub({}, {
      cwd,
      capture,
      readPackage: async () => ({ name: "private-app" }),
      confirm: async () => {
        prompted = true;
        return true;
      },
      run: () => assert.fail("Credential-bearing remotes must not be used"),
      log: () => {},
    }),
    (error) => {
      assert.match(error.message, /embedded credentials/);
      assert.equal(error.message.includes(fakeToken), false);
      return true;
    },
  );
  assert.equal(prompted, false);
});

test("secret detection rejects staged private keys without printing contents", async () => {
  const secret = [
    ["-----BEGIN", "PRIVATE KEY-----"].join(" "),
    "never-display-this",
    "",
  ].join("\n");
  const capture = (_command, args) => {
    if (args[0] === "diff") {
      return { available: true, status: 0, stdout: "src/config.js\0", stderr: "" };
    }
    if (args[0] === "show") {
      return { available: true, status: 0, stdout: secret, stderr: "" };
    }
    return assert.fail(`Unexpected git command: ${args.join(" ")}`);
  };

  await assert.rejects(
    assertSafeStagedFiles(process.cwd(), capture),
    (error) => {
      assert.match(error.message, /possible credential/);
      assert.doesNotMatch(error.message, /never-display-this/);
      return true;
    },
  );
});

test("Vercel deploy refusal runs checks but never invokes deploy", async () => {
  const cwd = await makeWorkspace();
  await mkdir(path.join(cwd, ".vercel"), { recursive: true });
  await writeFile(path.join(cwd, ".vercel", "project.json"), "{}");
  await writeFile(
    path.join(cwd, "package.json"),
    JSON.stringify({ scripts: { test: "vitest run", build: "vite build" } }),
  );
  const commands = [];

  const result = await deployToVercel({
    cwd,
    checkTool: () => true,
    captureTool: () => ({ available: true, status: 0, stdout: "user", stderr: "" }),
    confirm: async () => false,
    run: (command, args) => commands.push([command, args]),
    runTool: (command, args) => commands.push([command, args]),
    log: () => {},
  });

  assert.equal(result, false);
  assert.deepEqual(commands, [
    ["npm", ["test"]],
    ["npm", ["run", "build"]],
  ]);
});

test("Vercel rejects secret variables exposed through the Vite browser prefix", async () => {
  let commandRan = false;
  await assert.rejects(
    addVercelEnvironmentVariable("VITE_SUPABASE_SERVICE_ROLE_KEY", {
      cwd: process.cwd(),
      runTool: () => {
        commandRan = true;
      },
    }),
    /Never expose a secret or service-role key/,
  );
  assert.equal(commandRan, false);
});

test("Vercel secret values are delegated to its prompt, never command arguments", async () => {
  const cwd = await makeWorkspace();
  await mkdir(path.join(cwd, ".vercel"), { recursive: true });
  await writeFile(path.join(cwd, ".vercel", "project.json"), "{}");
  let command;

  const result = await addVercelEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY", {
    cwd,
    checkTool: () => true,
    captureTool: () => ({ available: true, status: 0, stdout: "user", stderr: "" }),
    confirm: async () => true,
    runTool: (_binary, _package, args) => {
      command = args;
    },
    log: () => {},
  });

  assert.equal(result, true);
  assert.deepEqual(command, ["env", "add", "SUPABASE_SERVICE_ROLE_KEY"]);
});

test("Claude stages stop before launch when authentication is unavailable", async () => {
  let launched = false;
  const capture = (_command, args) =>
    args[0] === "--version"
      ? { available: true, status: 0, stdout: "2.1.0", stderr: "" }
      : { available: true, status: 1, stdout: "", stderr: "" };

  await assert.rejects(
    runClaudeStage("plan", "", {
      cwd: process.cwd(),
      capture,
      run: () => {
        launched = true;
      },
    }),
    /not authenticated/,
  );
  assert.equal(launched, false);
});

test("workflow stops immediately when a stage is declined", async () => {
  const stages = [];
  const result = await runWorkflow(["plan", "develop"], "", {
    runStage: async (stage) => {
      stages.push(stage);
      return false;
    },
    log: () => {},
  });

  assert.equal(result.completed, false);
  assert.deepEqual(stages, ["plan"]);
});

test("Copilot prepare creates missing files and preserves existing instructions", async () => {
  const cwd = await makeWorkspace();
  await mkdir(path.join(cwd, "docs"), { recursive: true });
  await writeFile(
    path.join(cwd, "docs/PROJECT_SPEC.md"),
    "# Project specification\n\n## Desired features\n\n- Create projects\n- Search projects\n",
  );
  await mkdir(path.join(cwd, ".github"), { recursive: true });
  await writeFile(
    path.join(cwd, ".github/copilot-instructions.md"),
    "User-maintained instructions\n",
  );

  const first = await prepareCopilotProject({ cwd, log: () => {} });
  const second = await prepareCopilotProject({ cwd, log: () => {} });

  assert.equal(first.created.length, 3);
  assert.equal(first.unchanged.includes(".github/copilot-instructions.md"), true);
  assert.equal(second.created.length, 0);
  assert.equal(
    await readFile(path.join(cwd, ".github/copilot-instructions.md"), "utf8"),
    "User-maintained instructions\n",
  );
  assert.match(
    await readFile(path.join(cwd, "docs/TASKS.md"), "utf8"),
    /- \[ \] Create projects[\s\S]*- \[ \] Search projects/,
  );
});

test("Copilot run sends the prompt from the current project and asks before tool permissions", async () => {
  const calls = [];
  const logs = [];
  const messageId = "copilot-message-1";
  let sessionOptions;
  let eventHandler;
  let toolExecutions = 0;
  const emit = (type, data) => eventHandler({ type, data });
  const session = {
    on: (handler) => {
      eventHandler = handler;
      return () => {
        eventHandler = undefined;
      };
    },
    send: async ({ prompt }) => {
      calls.push(["send", prompt]);
      queueMicrotask(() => {
        void (async () => {
          emit("user.message", { messageId });
          emit("assistant.turn_start", { turnId: "turn-1" });
          emit("permission.requested", {
            requestId: "permission-1",
            permissionRequest: {
              kind: "shell",
              intention: "Run the project tests",
              fullCommandText: "node --test calculator.test.js",
              possiblePaths: ["calculator.test.js"],
              requestSandboxBypass: false,
            },
          });
          const approval = await sessionOptions.permissions.onRequest({
            kind: "shell",
            intention: "Run the project tests",
            fullCommandText: "node --test calculator.test.js",
            possiblePaths: ["calculator.test.js"],
            requestSandboxBypass: false,
          });
          calls.push(["permission-result", approval]);
          emit("permission.completed", {
            requestId: "permission-1",
            result: { kind: "approved" },
          });
          emit("tool.execution_start", {
            toolCallId: "tool-1",
            toolName: "shell",
          });
          await new Promise((resolve) => setTimeout(resolve, 30));
          toolExecutions += 1;
          emit("tool.execution_complete", { toolCallId: "tool-1" });
          emit("assistant.turn_end", { turnId: "turn-1" });
          emit("assistant.turn_start", { turnId: "turn-2" });
          emit("assistant.message", {
            messageId: "assistant-message-1",
            originatingMessageId: messageId,
            content: "The calculator tests passed.",
            toolRequests: [],
          });
          emit("assistant.turn_end", { turnId: "turn-2" });
          emit("session.idle", { mode: "interactive" });
        })().catch((error) => {
          emit("session.error", {
            originatingMessageId: messageId,
            message: error.message,
          });
        });
      });
      return messageId;
    },
    disconnect: async () => calls.push(["disconnect"]),
  };
  const result = await runIntegrationCommand(
    "copilot",
    "run",
    ["Update", "the", "project"],
    {
      copilot: {
        cwd: "/tmp/copilot-project",
        createClient: (options) => {
          calls.push(["client", options]);
          return {
            start: async () => calls.push(["start"]),
            createSession: async (options) => {
              calls.push(["session", options]);
              sessionOptions = options;
              return session;
            },
            stop: async () => calls.push(["stop"]),
          };
        },
        confirm: async (message, phrase) => {
          calls.push(["confirm", message, phrase]);
          return true;
        },
        log: (message) => logs.push(message),
        timeoutMs: 10,
      },
    },
  );

  assert.deepEqual(result, { content: "The calculator tests passed." });
  assert.equal(calls[0][1].mode, "coding-agent");
  assert.equal(sessionOptions.model, "auto");
  assert.equal(sessionOptions.workingDirectory, "/tmp/copilot-project");
  assert.deepEqual(calls.filter(([kind]) => kind === "send"), [
    ["send", "Update the project"],
  ]);
  assert.equal(calls.find(([kind]) => kind === "confirm")[2], "approve");
  assert.match(
    calls.find(([kind]) => kind === "confirm")[1],
    /node --test calculator\.test\.js/,
  );
  const approval = calls.find(([kind]) => kind === "permission-result")[1];
  assert.equal(approval.kind, "attributed");
  assert.equal(approval.result.kind, "approve-once");
  assert.equal(approval.result.approvedInteractively, true);
  assert.equal(approval.decisionContext.source, "human_response");
  assert.equal(toolExecutions, 1);
  assert.deepEqual(logs, ["The calculator tests passed."]);
  assert.deepEqual(
    calls
      .filter(([kind]) => ["start", "disconnect", "stop"].includes(kind))
      .map(([kind]) => kind),
    ["start", "disconnect", "stop"],
  );
  assert.equal(eventHandler, undefined);
});

test("Copilot run waits for a denied permission to complete without running its tool", async () => {
  const messageId = "copilot-denied-message";
  let eventHandler;
  let toolExecutions = 0;
  let approvalPhrase;
  const emit = (type, data) => eventHandler({ type, data });

  const result = await runCopilotPrompt("Change files", {
    createClient: () => ({
      start: async () => {},
      createSession: async (options) => ({
        on: (handler) => {
          eventHandler = handler;
          return () => {
            eventHandler = undefined;
          };
        },
        send: async () => {
          queueMicrotask(() => {
            void (async () => {
              emit("user.message", { messageId });
              emit("permission.requested", { requestId: "permission-denied" });
              const decision = await options.permissions.onRequest({
                kind: "shell",
                intention: "Run outside the sandbox",
                fullCommandText: "npm publish",
                requestSandboxBypass: true,
                requestSandboxBypassReason: "The sandbox blocked access",
              });
              assert.equal(decision.result.kind, "reject");
              if (decision.result.kind === "approve-once") toolExecutions += 1;
              emit("permission.completed", {
                requestId: "permission-denied",
                result: { kind: "denied-interactively-by-user" },
              });
              emit("assistant.message", {
                messageId: "assistant-denied",
                originatingMessageId: messageId,
                content: "I did not run the command.",
              });
              emit("session.idle", { mode: "interactive" });
            })();
          });
          return messageId;
        },
        disconnect: async () => {},
      }),
      stop: async () => {},
    }),
    confirm: async (_message, phrase) => {
      approvalPhrase = phrase;
      return false;
    },
    log: () => {},
    timeoutMs: 10,
  });

  assert.equal(result.content, "I did not run the command.");
  assert.equal(approvalPhrase, "approve-sandbox-bypass");
  assert.equal(toolExecutions, 0);
  assert.equal(eventHandler, undefined);
});

test("Copilot completion timeout fires only after the event stream is inactive", async () => {
  let eventHandler;
  let sends = 0;
  let disconnects = 0;
  let stops = 0;
  await assert.rejects(
    runCopilotPrompt("Wait for completion", {
      createClient: () => ({
        start: async () => {},
        createSession: async () => ({
          on: (handler) => {
            eventHandler = handler;
            return () => {
              eventHandler = undefined;
            };
          },
          send: async () => {
            sends += 1;
            eventHandler({
              type: "user.message",
              data: { messageId: "stalled-message" },
            });
            return "stalled-message";
          },
          disconnect: async () => {
            disconnects += 1;
          },
        }),
        stop: async () => {
          stops += 1;
        },
      }),
      log: () => {},
      timeoutMs: 15,
    }),
    /Timeout after 15ms waiting for Copilot session completion/,
  );

  assert.equal(sends, 1);
  assert.equal(disconnects, 1);
  assert.equal(stops, 1);
  assert.equal(eventHandler, undefined);
});

test("Copilot run rejects when the runtime becomes unavailable during an active turn", async () => {
  let eventHandler;
  let disconnects = 0;
  let stops = 0;
  let statusChecks = 0;

  await assert.rejects(
    runCopilotPrompt("Complete this task", {
      createClient: () => ({
        start: async () => {},
        getStatus: async () => {
          statusChecks += 1;
          throw new Error("Copilot runtime disconnected");
        },
        createSession: async () => ({
          on: (handler) => {
            eventHandler = handler;
            return () => {
              eventHandler = undefined;
            };
          },
          send: async () => {
            eventHandler({
              type: "user.message",
              data: { messageId: "runtime-loss-message" },
            });
            eventHandler({
              type: "assistant.turn_start",
              data: { turnId: "runtime-loss-turn" },
            });
            return "runtime-loss-message";
          },
          disconnect: async () => {
            disconnects += 1;
          },
        }),
        stop: async () => {
          stops += 1;
        },
      }),
      log: () => {},
      timeoutMs: 15,
      runtimeHealthCheckIntervalMs: 5,
    }),
    /Copilot runtime disconnected/,
  );

  assert.equal(statusChecks, 1);
  assert.equal(disconnects, 1);
  assert.equal(stops, 1);
  assert.equal(eventHandler, undefined);
});

test("Copilot run propagates runtime errors and aborted completion", async () => {
  for (const terminalEvent of [
    {
      type: "session.error",
      data: {
        originatingMessageId: "failed-message",
        message: "Runtime stopped unexpectedly",
      },
      error: /Runtime stopped unexpectedly/,
    },
    {
      type: "session.idle",
      data: { aborted: true, mode: "interactive" },
      error: /aborted before completion/,
    },
  ]) {
    const messageId = "failed-message";
    let eventHandler;
    let stopped = false;
    await assert.rejects(
      runCopilotPrompt("Complete this task", {
        createClient: () => ({
          start: async () => {},
          createSession: async () => ({
            on: (handler) => {
              eventHandler = handler;
              return () => {
                eventHandler = undefined;
              };
            },
            send: async () => {
              eventHandler({
                type: "user.message",
                data: { messageId },
              });
              eventHandler(terminalEvent);
              return messageId;
            },
            disconnect: async () => {},
          }),
          stop: async () => {
            stopped = true;
          },
        }),
        log: () => {},
      }),
      terminalEvent.error,
    );
    assert.equal(stopped, true);
    assert.equal(eventHandler, undefined);
  }
});

test("Copilot run defaults to the invoking directory and honors --cwd without touching either directory", async () => {
  const invocationDirectory = await makeWorkspace();
  const selectedDirectory = await makeWorkspace();
  const originalDirectory = process.cwd();
  const sessionDirectories = [];
  const createClient = () => ({
    start: async () => {},
    createSession: async (options) => {
      sessionDirectories.push(options.workingDirectory);
      let listener;
      return {
        on: (handler) => {
          listener = handler;
          return () => {
            listener = undefined;
          };
        },
        send: async () => {
          listener({ type: "user.message", data: { messageId: "cwd-message" } });
          listener({
            type: "assistant.message",
            data: {
              messageId: "cwd-response",
              originatingMessageId: "cwd-message",
              content: "Done.",
            },
          });
          listener({ type: "session.idle", data: { mode: "interactive" } });
          return "cwd-message";
        },
        disconnect: async () => {},
      };
    },
    stop: async () => {},
  });

  try {
    process.chdir(invocationDirectory);
    await run(["copilot", "run", "Inspect", "this", "project"], {
      copilot: { createClient, log: () => {} },
    });
    await run(
      ["copilot", "run", "--cwd", selectedDirectory, "Inspect", "this", "project"],
      { copilot: { createClient, log: () => {} } },
    );
  } finally {
    process.chdir(originalDirectory);
  }

  assert.deepEqual(sessionDirectories, [invocationDirectory, selectedDirectory]);
  assert.deepEqual(await readdir(invocationDirectory), []);
  assert.deepEqual(await readdir(selectedDirectory), []);
});

test("Supabase design worksheet is local, requirements-based, and idempotent", async () => {
  const cwd = await makeWorkspace();
  await mkdir(path.join(cwd, "docs"), { recursive: true });
  await writeFile(
    path.join(cwd, "docs/PROJECT_SPEC.md"),
    "# Project specification\n\n## Desired features\n\n- Manage team tasks\n",
  );

  const first = await prepareSupabaseDesign({ cwd, log: () => {} });
  const second = await prepareSupabaseDesign({ cwd, log: () => {} });
  const design = await readFile(
    path.join(cwd, "docs/DATABASE_DESIGN.md"),
    "utf8",
  );

  assert.deepEqual(first, { created: true });
  assert.deepEqual(second, { created: false });
  assert.match(design, /Manage team tasks/);
  assert.match(design, /relationships, indexes, ownership, and least-privilege RLS policies/);
  assert.match(design, /Do not apply migrations or change hosted resources/);
});

test("Copilot status distinguishes project preparation from unverifiable Copilot access", async () => {
  const cwd = await makeWorkspace();
  await mkdir(path.join(cwd, ".github"), { recursive: true });
  await mkdir(path.join(cwd, "docs"), { recursive: true });
  for (const file of [
    ".github/copilot-instructions.md",
    "docs/REQUIREMENTS.md",
    "docs/ARCHITECTURE.md",
    "docs/TASKS.md",
  ]) {
    await writeFile(path.join(cwd, file), "prepared\n");
  }
  const calls = [];
  const status = await copilotStatus({
    cwd,
    capture: (_command, args) => {
      calls.push(args);
      return { available: true, status: args[0] === "--version" ? 0 : 1 };
    },
    log: () => {},
  });

  assert.equal(status.prepared, true);
  assert.equal(status.githubCliAvailable, true);
  assert.equal(status.githubAuthenticated, false);
  assert.deepEqual(calls, [["--version"], ["auth", "status"]]);
});

test("default workflow prepares Copilot files and verifies without Claude", async () => {
  const completed = [];
  const result = await runWorkflow(undefined, "", {
    cwd: process.cwd(),
    prepare: async () => completed.push("prepare"),
    checks: async () => completed.push("verify"),
    runStage: () => assert.fail("Default workflow must not invoke Claude"),
    log: () => {},
  });

  assert.equal(result.completed, true);
  assert.deepEqual(completed, ["prepare", "verify"]);
});
