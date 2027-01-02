# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

## Desired features

{{FEATURES_MARKDOWN}}

## Getting started

```sh
npm install
cp .env.example .env.local
npm run dev
```

Run `devfactory supabase env` to safely create `.env.local` from public Supabase
configuration, or edit it manually. Never put a `service_role` key in this
frontend project.

Review [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md),
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and
[docs/SECURITY.md](docs/SECURITY.md) before implementing features or database
changes. Use the prepared GitHub Copilot Agent tasks in `docs/TASKS.md`.
Database tables and RLS policies must be traceable to reviewed requirements.

## Build and deploy

```sh
npm test
npm run build
```

The included `vercel.json` configures the Vite build output. Deploy only after
logging into Vercel and explicitly authorizing the deployment.

The scaffold is prepared for GitHub Copilot Agent and does not require Claude
Code. Run `devfactory copilot status` to check the local preparation and
available GitHub CLI authentication, or `devfactory copilot prepare` to add any
missing instruction and planning files. Copilot access itself must be
authenticated and available in VS Code. Supabase CLI and Vercel CLI integration
commands are documented in [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).
