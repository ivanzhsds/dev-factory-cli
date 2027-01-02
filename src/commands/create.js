import { spawnSync } from "node:child_process";
import { lstat, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline/promises";
import { prepareCopilotProject } from "../integrations/copilot.js";

const templatePath = fileURLToPath(
  new URL("../../templates/react-vite/", import.meta.url),
);
const allowedProjectName = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/;

export async function createProject(options) {
  const details = await resolveProjectDetails(options);
  const slug = slugify(details.name);
  const parentPath = path.resolve(options.output ?? process.cwd());
  const projectPath = path.join(parentPath, slug);

  let parentStats;
  try {
    parentStats = await lstat(parentPath);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`Output directory does not exist: ${parentPath}`);
    }
    throw error;
  }
  if (!parentStats.isDirectory()) {
    throw new Error(`Output path is not a directory: ${parentPath}`);
  }

  try {
    await lstat(projectPath);
    throw new Error(`Project directory already exists: ${projectPath}`);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  await mkdir(projectPath);
  await renderTemplate(templatePath, projectPath, {
    "{{PROJECT_NAME}}": details.name,
    "{{PROJECT_DESCRIPTION}}": details.description,
    "{{PROJECT_DESCRIPTION_JSON}}": JSON.stringify(details.description),
    "{{PROJECT_DESCRIPTION_HTML}}": escapeHtml(details.description),
    "{{PROJECT_DESCRIPTION_JSX}}": escapeJsxText(details.description),
    "{{PROJECT_SLUG}}": slug,
    "{{FEATURES_MARKDOWN}}": details.features.map((feature) => `- ${feature}`).join("\n"),
    "{{FEATURES_SPEC}}": details.features.map((feature) => `- ${feature}`).join("\n"),
    "{{FEATURES_JSX}}": details.features
      .map((feature) => `          <li>${escapeJsxText(feature)}</li>`)
      .join("\n"),
    "{{FIRST_FEATURE_JSON}}": JSON.stringify(details.features[0]),
  });
  await prepareCopilotProject({ cwd: projectPath, log: () => {} });

  if (options.git) {
    runCommand("git", ["init"], projectPath, "Git initialization");
  }

  if (options.install) {
    runCommand("npm", ["install"], projectPath, "dependency installation");
  }

  return {
    path: projectPath,
    installSkipped: !options.install,
    gitSkipped: !options.git,
  };
}

async function resolveProjectDetails(options) {
  let { name, description, features } = options;
  const missingDetails = !name || !description || features.length === 0;

  if (missingDetails && !process.stdin.isTTY) {
    throw new Error(
      "Project name, --description, and at least one --feature are required when not using an interactive terminal.",
    );
  }

  if (missingDetails) {
    const terminal = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    try {
      name ||= await terminal.question("Project name: ");
      description ||= await terminal.question("Short project description: ");
      if (features.length === 0) {
        console.log("Enter one feature per line. Press Enter on an empty line to finish.");
        while (true) {
          const feature = await terminal.question(`Feature ${features.length + 1}: `);
          if (!feature.trim()) {
            break;
          }
          features.push(feature);
        }
      }
    } finally {
      terminal.close();
    }
  }

  name = name.trim();
  description = description.trim().replace(/\s+/g, " ");
  features = features.map((feature) => feature.trim().replace(/\s+/g, " ")).filter(Boolean);

  if (!allowedProjectName.test(name)) {
    throw new Error(
      "Project name must start with a letter or number and contain only letters, numbers, spaces, dots, underscores, or hyphens (up to 60 characters).",
    );
  }
  if (!description || description.length > 1000) {
    throw new Error("Description must contain between 1 and 1000 characters.");
  }
  if (features.length === 0) {
    throw new Error("Provide at least one non-empty feature.");
  }
  if (features.some((feature) => feature.length > 300)) {
    throw new Error("Each feature must be 300 characters or fewer.");
  }

  return { name, description, features };
}

function slugify(name) {
  const slug = name
    .toLowerCase()
    .replace(/[ ._]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!slug) {
    throw new Error("Project name must produce a valid directory name.");
  }
  return slug;
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeJsxText(value) {
  return escapeHtml(value).replaceAll("{", "&#123;").replaceAll("}", "&#125;");
}

async function renderTemplate(sourcePath, destinationPath, replacements) {
  const entries = await readdir(sourcePath, { withFileTypes: true });

  for (const entry of entries) {
    const source = path.join(sourcePath, entry.name);
    const destination = path.join(destinationPath, entry.name);

    if (entry.isSymbolicLink()) {
      throw new Error(`Template must not contain symbolic links: ${source}`);
    }
    if (entry.isDirectory()) {
      await mkdir(destination);
      await renderTemplate(source, destination, replacements);
      continue;
    }
    if (!entry.isFile()) {
      throw new Error(`Unsupported template entry: ${source}`);
    }

    const contents = (await readFile(source, "utf8")).replace(
      /\{\{[A-Z_]+\}\}/g,
      (placeholder) => replacements[placeholder] ?? placeholder,
    );
    await writeFile(destination, contents);
  }
}

function runCommand(command, args, cwd, operation) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });

  if (result.error) {
    throw new Error(`Could not run ${operation}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${operation} failed with exit code ${result.status}. Project files remain at ${cwd}`);
  }
}
