# Integrations

## Supabase CLI commands

Run these commands from the generated project:

```sh
devfactory supabase status
devfactory supabase install
devfactory supabase login
devfactory supabase env
devfactory supabase link <20-character-project-ref>
devfactory supabase migration <migration-name>
devfactory supabase design
devfactory supabase push
```

The CLI install command adds the official Supabase CLI as a project dev
dependency. Linking, hosted project creation, and applying migrations each
require explicit typed approval. Migration pushes with detected destructive
SQL require the stronger `apply-destructive` approval. The official Supabase
CLI still performs its own confirmation.

`devfactory supabase env` prompts for only the project URL and publishable/anon
key, verifies the key is not a service-role key, and creates a mode-0600
`.env.local` only when the file does not exist and `.gitignore` excludes it. The
values are public browser configuration; never enter a secret key.

The project includes `@supabase/supabase-js`, a browser client, an example
environment file, and `supabase/config.toml` for the official Supabase CLI.

1. Create or select a Supabase project and organization and obtain its project
   URL and publishable/anon key.
2. Copy `.env.example` to `.env.local`, then fill in those public values.
3. Install and authenticate the official Supabase CLI separately if you want
   to run local database commands. Review migrations before applying them.
4. Review `docs/REQUIREMENTS.md`, then run `devfactory supabase design` to
   create `docs/DATABASE_DESIGN.md`. Use GitHub Copilot Agent to complete the
   requirements-based table, relationship, index, and RLS design. Review any
   resulting SQL before `devfactory supabase push`.

`devfactory supabase create <slug>` starts the official hosted-project flow
after an approval prompt; the Supabase CLI asks for organization, region,
database password, plan, and its own final confirmation. No account login,
project creation, or migration has been performed by scaffolding.

## GitHub Copilot

The scaffold includes `.github/copilot-instructions.md` and the requirements,
architecture, and task files used by Copilot Agent. Run
`devfactory copilot status` or `devfactory copilot prepare`. Sign in to GitHub
and confirm Copilot access in VS Code; the CLI cannot verify entitlement or
extension sign-in. `devfactory workflow` prepares these files and runs tests
and a build without requiring Claude Code or another AI CLI.

Legacy Claude Code files and commands are optional and are not part of the
default flow.

## Vercel

`vercel.json` configures the Vite build command and output directory. Run
`devfactory vercel status`, `devfactory vercel install`, and
`devfactory vercel login`. Then use `devfactory vercel link`,
`devfactory vercel env add <NAME>`, `devfactory vercel build`, and, only after
approval, `devfactory vercel deploy`. Variable values are entered into the
official CLI prompt and are never passed as command arguments. No project was
linked or deployed automatically.

## GitHub

Run `devfactory github status` to check GitHub CLI authentication, then
`devfactory github publish [owner/repo]`. Publication defaults to a private
repository and requires an explicit `publish` confirmation. The command checks
staged files for common credential patterns before creating a commit or
publishing. Review the project before approving; heuristic secret detection
cannot guarantee that every credential is found.
