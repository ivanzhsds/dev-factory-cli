import { spawnSync } from "node:child_process";

export function captureCommand(command, args, cwd = process.cwd()) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
  });

  return {
    available: !result.error,
    error: result.error,
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

export function runCommand(command, args, cwd = process.cwd()) {
  const result = spawnSync(command, args, {
    cwd,
    shell: false,
    stdio: "inherit",
  });

  if (result.error) {
    if (result.error.code === "ENOENT") {
      throw new Error(`${command} is not installed or is not available on PATH.`);
    }
    throw new Error(`Could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const outcome = result.status === null ? "was terminated" : `exited with code ${result.status}`;
    throw new Error(`${command} ${outcome}.`);
  }
}

export function checkCommand(command, args, cwd = process.cwd()) {
  const result = captureCommand(command, args, cwd);
  return result.available && result.status === 0;
}

export function getPackageCommand(packageName, args) {
  return ["exec", "--no", "--", packageName, ...args];
}

export function runProjectTool(binary, packageName, args, cwd = process.cwd()) {
  if (checkCommand(binary, ["--version"], cwd)) {
    runCommand(binary, args, cwd);
    return;
  }

  const packageVersionArgs = getPackageCommand(packageName, ["--version"]);
  if (checkCommand("npm", packageVersionArgs, cwd)) {
    runCommand("npm", getPackageCommand(packageName, args), cwd);
    return;
  }

  throw new Error(
    `${binary} is not installed. Install ${packageName} in this project with npm, or install the official CLI for your operating system.`,
  );
}

export function checkProjectTool(binary, packageName, cwd = process.cwd()) {
  return (
    checkCommand(binary, ["--version"], cwd) ||
    checkCommand("npm", getPackageCommand(packageName, ["--version"]), cwd)
  );
}

export function captureProjectTool(binary, packageName, args, cwd = process.cwd()) {
  if (checkCommand(binary, ["--version"], cwd)) {
    return captureCommand(binary, args, cwd);
  }
  return captureCommand("npm", getPackageCommand(packageName, args), cwd);
}
