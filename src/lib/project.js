import { access, readFile } from "node:fs/promises";
import path from "node:path";

export async function requireProjectFile(cwd, relativePath, description = relativePath) {
  try {
    await access(path.join(cwd, relativePath));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`Run this command from a project containing ${description}.`);
    }
    throw error;
  }
}

export async function readProjectPackage(cwd) {
  await requireProjectFile(cwd, "package.json");
  return JSON.parse(await readFile(path.join(cwd, "package.json"), "utf8"));
}

export async function requireGeneratedProject(cwd) {
  await requireProjectFile(cwd, "package.json");
  await requireProjectFile(cwd, "docs/PROJECT_SPEC.md", "docs/PROJECT_SPEC.md");
}
