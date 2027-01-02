export const usage = `DevFactory CLI

Usage:
  devfactory create [name] [options]
  devfactory copilot <status|prepare>
  devfactory copilot run [--cwd <directory>] <prompt>
  devfactory workflow [--stage <stage>] [--context <text>]
  devfactory supabase <status|install|login|env|link|create|migration|design|push>
  devfactory claude <status|install|login|init|plan|develop|integrate|fix|review|prepare-deploy>
  devfactory github <status|publish>
  devfactory vercel <status|install|login|link|env|build|deploy>

Options:
  -n, --name <name>            Project name
  -d, --description <text>     Short project description
  -f, --feature <text>         Desired feature (repeatable)
  -o, --output <directory>     Existing parent directory (default: current directory)
      --skip-install           Do not run npm install
      --skip-git               Do not run git init
      --workflow               Prepare Copilot files and run tests/build after creation
  -h, --help                   Show this help

If required details are omitted, DevFactory asks for them in an interactive terminal.

Publishing, hosted project creation, and applying remote migrations require
separate commands and explicit typed approval.`;

export function parseCreateOptions(args) {
  const options = { features: [], install: true, git: true, workflow: false };
  const valueOptions = new Map([
    ["--name", "name"],
    ["-n", "name"],
    ["--description", "description"],
    ["-d", "description"],
    ["--feature", "features"],
    ["-f", "features"],
    ["--output", "output"],
    ["-o", "output"],
  ]);

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--help" || argument === "-h") {
      return { ...options, help: true };
    }

    if (argument === "--skip-install") {
      options.install = false;
      continue;
    }

    if (argument === "--skip-git") {
      options.git = false;
      continue;
    }

    if (argument === "--workflow") {
      options.workflow = true;
      continue;
    }

    const optionName = valueOptions.get(argument);
    if (optionName) {
      const value = args[index + 1];
      if (!value || value.startsWith("-")) {
        throw new Error(`Option ${argument} requires a value.`);
      }

      if (optionName === "features") {
        options.features.push(value);
      } else {
        options[optionName] = value;
      }
      index += 1;
      continue;
    }

    if (argument.startsWith("-")) {
      throw new Error(`Unknown option "${argument}".\n\n${usage}`);
    }

    if (options.name) {
      throw new Error(`Unexpected argument "${argument}".`);
    }
    options.name = argument;
  }

  return options;
}
