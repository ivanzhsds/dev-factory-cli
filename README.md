# DevFactory CLI

DevFactory CLI creates a ready-to-develop React + Vite + JavaScript application
with Supabase configuration and GitHub Copilot Agent instructions. The main
workflow does not require Claude Code.

## Requirements

- Node.js 20.19.x or 22.12+ and npm
- Git (unless using `--skip-git`)
- An internet connection to install generated project dependencies (unless using
  `--skip-install`)

The CLI uses the GitHub Copilot SDK; install dependencies with `npm install`.

## Run from this repository

```sh
node ./bin/devfactory.js create
```

The interactive prompts ask for the project name, a short description, and one
feature per line. Press Enter on an empty feature to finish.

The same command can run without prompts:

```sh
node ./bin/devfactory.js create task-tracker \
  --description "Track work across teams" \
  --feature "Create and assign tasks" \
  --feature "View project activity"
```

Pass `--output ./projects` to choose an existing parent directory. Use
`--skip-install` to defer `npm install`, or `--skip-git` to defer `git init`.
DevFactory will refuse to write into an existing project directory.
Add `--workflow` to prepare Copilot files and run tests and the production
build after creation. It requires dependencies to be installed; it does not
publish or create hosted resources.

## Integration commands

Run these commands from the generated project:

```sh
devfactory copilot status
devfactory copilot prepare
devfactory copilot run "Review this project and suggest the next implementation step"
devfactory copilot run --cwd /tmp/another-project "Review this project"

devfactory supabase status
devfactory supabase install
devfactory supabase login
devfactory supabase env
devfactory supabase link <project-ref>
devfactory supabase create <lowercase-project-slug>
devfactory supabase migration <name>
devfactory supabase design
devfactory supabase push

devfactory workflow

devfactory github status
devfactory github publish [owner/repo]
devfactory github publish [owner/repo] --public

devfactory vercel status
devfactory vercel install
devfactory vercel login
devfactory vercel link
devfactory vercel env add VITE_SUPABASE_URL
devfactory vercel build
devfactory vercel deploy
```

Hosted-project creation, migration pushes, repository publication, and
production deployments require interactive typed approval. The tool does not
pass environment-variable values or authentication tokens as command-line
arguments. Supabase and Vercel CLI install commands add project-local dev
dependencies. `copilot run` starts a local SDK coding-agent session in the
current directory and asks for approval before each requested tool permission;
sandbox bypass requests require a separate confirmation phrase. The SDK uses
the configured Copilot runtime authentication and does not require the GitHub
CLI. Copilot preparation remains local. Optional legacy Claude commands remain
available but are not used by the default workflow.

To install the CLI globally from this checkout:

```sh
npm install --global .
devfactory create
```

## What gets generated

- A React + Vite application using JavaScript and modern CSS.
- Supabase JavaScript client setup and a `.env.example` containing only public
  browser configuration placeholders.
- A runnable Vitest/Testing Library test setup for generated application
  features.
- A project specification, Copilot instructions, requirements, architecture,
  and actionable agent task list based on the supplied description and features.
- Optional legacy Claude Code instructions, agents, and reusable skills.
- A Supabase CLI project configuration, an RLS/schema design checklist, and
  Vercel build configuration.
- A Git repository, unless `--skip-git` is specified.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/SECURITY.md](docs/SECURITY.md), and
[docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) for implementation boundaries and
setup steps.

## Development

```sh
npm test
```

The CLI uses Node.js built-ins only. Generated application dependencies are
installed separately in each new project.
