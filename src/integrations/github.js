import path from "node:path";
import { confirmAction } from "../lib/confirm.js";
import { readProjectPackage } from "../lib/project.js";
import { captureCommand, runCommand } from "../lib/process.js";

const repositoryNamePattern =
  /^(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)?[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const secretPatterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bsk-ant-api[A-Za-z0-9_-]{20,}\b/,
  /\bsb_secret_[A-Za-z0-9_-]{20,}\b/,
  /\bVITE_[A-Z0-9_]*SERVICE_ROLE[A-Z0-9_]*\s*=\s*[^#\s]+/i,
];

export async function githubStatus(deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const capture = deps.capture ?? captureCommand;
  const version = capture("gh", ["--version"], cwd);

  if (!version.available || version.status !== 0) {
    (deps.log ?? console.log)("GitHub CLI (gh) is not installed.");
    return { available: false, authenticated: false };
  }

  const auth = capture("gh", ["auth", "status"], cwd);
  const authenticated = auth.available && auth.status === 0;
  (deps.log ?? console.log)(
    authenticated
      ? "GitHub CLI is installed and authenticated."
      : "GitHub CLI is installed, but not authenticated. Run `gh auth login`.",
  );
  return { available: true, authenticated };
}

export async function publishToGitHub(options = {}, deps = {}) {
  const cwd = deps.cwd ?? process.cwd();
  const capture = deps.capture ?? captureCommand;
  const run = deps.run ?? runCommand;
  const log = deps.log ?? console.log;
  const status = await githubStatus({ ...deps, cwd, log: () => {} });
  if (!status.available) {
    throw new Error("Install GitHub CLI (gh) before publishing.");
  }
  if (!status.authenticated) {
    throw new Error("GitHub CLI is not authenticated. Run `gh auth login` and retry.");
  }

  const rootResult = capture("git", ["rev-parse", "--show-toplevel"], cwd);
  if (!rootResult.available || rootResult.status !== 0) {
    throw new Error("Run this command inside an initialized Git repository.");
  }
  const projectRoot = rootResult.stdout.trim();
  const pkg = await (deps.readPackage ?? readProjectPackage)(projectRoot);
  const repositoryName = options.name ?? pkg.name ?? path.basename(projectRoot);
  const visibility = options.visibility ?? "private";
  if (!repositoryNamePattern.test(repositoryName)) {
    throw new Error("Repository name must be a GitHub name or owner/name using letters, numbers, dots, underscores, and hyphens.");
  }
  if (!["private", "public", "internal"].includes(visibility)) {
    throw new Error("Choose repository visibility: private, public, or internal.");
  }

  const staged = capture("git", ["diff", "--cached", "--quiet"], projectRoot);
  if (!staged.available || staged.status !== 0) {
    throw new Error("The Git index already contains staged changes. Commit or unstage them before publishing.");
  }
  const originResult = capture("git", ["remote", "get-url", "origin"], projectRoot);
  const hasOrigin = originResult.available && originResult.status === 0;
  if (hasOrigin && containsRemoteCredentials(originResult.stdout.trim())) {
    throw new Error(
      "The existing origin URL appears to contain embedded credentials. Configure Git's credential manager and remove credentials from the remote URL before publishing.",
    );
  }
  const action = hasOrigin
    ? "Create a local commit if needed and push to the existing origin? Its URL will not be displayed."
    : `Create a ${visibility} GitHub repository "${repositoryName}", commit local project files, set origin, and push?`;

  if (!(await (deps.confirm ?? confirmAction)(action, "publish"))) {
    log("GitHub publication cancelled.");
    return false;
  }

  const hasHead = capture("git", ["rev-parse", "--verify", "HEAD"], projectRoot);
  run("git", ["add", "--all"], projectRoot);
  try {
    await assertSafeStagedFiles(projectRoot, capture);
  } catch (error) {
    const stagedPaths = capture("git", ["diff", "--cached", "--name-only", "-z"], projectRoot);
    if (stagedPaths.available && stagedPaths.status === 0) {
      const files = stagedPaths.stdout.split("\0").filter(Boolean);
      if (hasHead.status === 0) {
        run("git", ["restore", "--staged", "--", "."], projectRoot);
      } else if (files.length > 0) {
        run("git", ["rm", "--cached", "--quiet", "--ignore-unmatch", "--", ...files], projectRoot);
      }
    }
    throw error;
  }

  const pending = capture("git", ["diff", "--cached", "--quiet"], projectRoot);
  if (!pending.available || pending.status !== 0) {
    run(
      "git",
      ["commit", "-m", hasHead.status === 0 ? "Publish project changes" : "Initial project commit"],
      projectRoot,
    );
  } else if (hasHead.status !== 0) {
    throw new Error("No files are available for the initial commit.");
  }

  if (hasOrigin) {
    run("git", ["push", "--set-upstream", "origin", "HEAD"], projectRoot);
  } else {
    run(
      "gh",
      ["repo", "create", repositoryName, `--${visibility}`, "--source=.", "--remote=origin", "--push"],
      projectRoot,
    );
  }

  log("GitHub repository operation completed. Verify the remote and pushed commit in GitHub.");
  return true;
}

export async function assertSafeStagedFiles(projectRoot, capture = captureCommand) {
  const result = capture("git", ["diff", "--cached", "--name-only", "-z"], projectRoot);
  if (!result.available || result.status !== 0) {
    throw new Error("Could not inspect staged paths before publishing.");
  }

  const files = result.stdout.split("\0").filter(Boolean);
  for (const file of files) {
    const baseName = path.basename(file);
    if (
      (/(?:^|\/)\.env(?:$|\.)/i.test(file) && baseName !== ".env.example") ||
      /\.(?:pem|key)$/i.test(file) ||
      /(?:secret|credentials?)/i.test(baseName)
    ) {
      throw new Error(`Refusing to publish sensitive-looking file ${JSON.stringify(file)}.`);
    }

    const contentResult = capture("git", ["show", `:${file}`], projectRoot);
    if (!contentResult.available || contentResult.status !== 0) {
      throw new Error(`Could not inspect staged file ${JSON.stringify(file)} for secrets.`);
    }
    const content = contentResult.stdout;
    if (content.includes("\0")) {
      continue;
    }

    if (secretPatterns.some((pattern) => pattern.test(content)) || containsServiceRoleJwt(content)) {
      throw new Error(
        `Refusing to publish a possible credential in ${JSON.stringify(file)}. Secret content was not displayed.`,
      );
    }
  }
}

function containsServiceRoleJwt(content) {
  const candidates = content.match(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g) ?? [];
  return candidates.some((token) => {
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
      return payload.role === "service_role";
    } catch {
      return false;
    }
  });
}

function containsRemoteCredentials(remote) {
  return (
    /:\/\/[^/@]+:[^/@]+@/.test(remote) ||
    /\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}\b/.test(remote)
  );
}
