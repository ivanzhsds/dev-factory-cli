import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const cliPath = path.join(repositoryRoot, "bin/devfactory.js");
const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

async function makeWorkspace() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "devfactory-test-"));
  temporaryDirectories.push(directory);
  return directory;
}

function runCli(cwd, args) {
  return spawnSync(process.execPath, [cliPath, "create", ...args], {
    cwd,
    encoding: "utf8",
  });
}

test("creates a complete scaffold without installing or initializing Git", async () => {
  const workspace = await makeWorkspace();
  const result = runCli(workspace, [
    "Issue Board",
    "--description",
    "Track work <safely>",
    "--feature",
    "Create and assign issues",
    "--feature",
    "Filter the issue list",
    "--skip-install",
    "--skip-git",
  ]);

  assert.equal(result.status, 0, result.stderr);
  const projectPath = path.join(workspace, "issue-board");
  const packageJson = JSON.parse(
    await readFile(path.join(projectPath, "package.json"), "utf8"),
  );
  assert.equal(packageJson.name, "issue-board");
  assert.equal(packageJson.dependencies["@supabase/supabase-js"] !== undefined, true);
  assert.equal(packageJson.scripts.test, "vitest run");

  const spec = await readFile(path.join(projectPath, "docs/PROJECT_SPEC.md"), "utf8");
  assert.match(spec, /Track work <safely>/);
  assert.match(spec, /Create and assign issues/);
  assert.match(spec, /Filter the issue list/);
  assert.match(spec, /Project specification/);
  const copilotInstructions = await readFile(
    path.join(projectPath, ".github/copilot-instructions.md"),
    "utf8",
  );
  assert.match(copilotInstructions, /GitHub Copilot instructions/);
  assert.match(copilotInstructions, /Do not introduce Claude Code as a prerequisite/);
  const requirements = await readFile(
    path.join(projectPath, "docs/REQUIREMENTS.md"),
    "utf8",
  );
  assert.match(requirements, /Create and assign issues/);
  const tasks = await readFile(path.join(projectPath, "docs/TASKS.md"), "utf8");
  assert.match(tasks, /Implement and test:\n  - \[ \] Create and assign issues/);
  assert.match(tasks, /- \[ \] Filter the issue list/);
  assert.match(tasks, /least-privilege RLS policies/);
  const app = await readFile(path.join(projectPath, "src/App.jsx"), "utf8");
  assert.match(app, /docs\/TASKS\.md/);
  assert.doesNotMatch(app, /CLAUDE\.md/);

  assert.match(app, /<li>Create and assign issues<\/li>/);
  assert.match(app, /<li>Filter the issue list<\/li>/);
  assert.match(app, /Track work &lt;safely&gt;/);
  assert.doesNotMatch(app, /\{\{[A-Z_]+\}\}/);

  const html = await readFile(path.join(projectPath, "index.html"), "utf8");
  assert.match(html, /Track work &lt;safely&gt;/);
  assert.doesNotMatch(html, /\{\{[A-Z_]+\}\}/);

  const envExample = await readFile(path.join(projectPath, ".env.example"), "utf8");
  assert.match(envExample, /VITE_SUPABASE_URL=/);
  assert.doesNotMatch(envExample, /service_role/i);
  assert.match(
    await readFile(path.join(projectPath, ".claude/agents/database-architect.md"), "utf8"),
    /RLS policies/,
  );
  assert.match(
    await readFile(path.join(projectPath, "vercel.json"), "utf8"),
    /"outputDirectory": "dist"/,
  );
  const appTest = await readFile(path.join(projectPath, "tests/App.test.jsx"), "utf8");
  assert.match(appTest, /Create and assign issues/);
  assert.doesNotMatch(appTest, /\{\{[A-Z_]+\}\}/);
  assert.match(result.stdout, /Run `npm install`/);
});

test("refuses to overwrite an existing project directory", async () => {
  const workspace = await makeWorkspace();
  const existingProject = path.join(workspace, "my-app");
  await mkdir(existingProject);
  await writeFile(path.join(existingProject, "keep.txt"), "preserve");

  const result = runCli(workspace, [
    "My App",
    "--description",
    "A useful application",
    "--feature",
    "Manage records",
    "--skip-install",
    "--skip-git",
  ]);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /already exists/);
  assert.equal(await readFile(path.join(existingProject, "keep.txt"), "utf8"), "preserve");
});

test("requires complete project details in a non-interactive terminal", async () => {
  const workspace = await makeWorkspace();
  const result = runCli(workspace, ["My App", "--skip-install", "--skip-git"]);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--description, and at least one --feature are required/);
});

test("rejects unsafe project names before writing files", async () => {
  const workspace = await makeWorkspace();
  const result = runCli(workspace, [
    "../outside",
    "--description",
    "A useful application",
    "--feature",
    "Manage records",
    "--skip-install",
    "--skip-git",
  ]);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Project name must start/);
  assert.deepEqual(await readdir(workspace), []);
});
