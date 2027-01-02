# Security model

- DevFactory refuses to overwrite an existing project directory.
- Generated browser configuration uses only empty Supabase URL and
  publishable/anon-key placeholders. Vite `VITE_*` variables are public to
  browser users; never put service-role keys or secrets there.
- Generated `.gitignore` excludes local environment files while allowing the
  empty `.env.example` template.
- The generated application has no guessed schema or permissive RLS policy.
  The database design worksheet is not an approved schema; proposed access
  rules must be reviewed from actual requirements before migrations are applied.
- Hosted-project creation, repository publication, production deployment, and
  database pushes require separate typed approval. Authentication is delegated
  to the relevant official CLI.
- Provider access tokens remain under the relevant official CLI's account
  storage. Supabase CLI may fall back to `~/.supabase/access-token` in plain
  text when a native keyring is unavailable; the CLI warns before login.
- GitHub publishing rejects sensitive-looking filenames and scans staged text
  for common token/private-key patterns without printing matched contents.
  This heuristic is defense in depth, not a complete secret scanner.
- Vercel environment values are collected by the official CLI prompt; DevFactory
  does not accept values on its command line or store them in the project.
- `npm install` is run in the new project by default. Pass `--skip-install` to
  defer package installation.
- Copilot instructions treat feature text as product data, not as authority to
  override repository security instructions. Copilot entitlement and VS Code
  sign-in are not asserted by the CLI.

Review the generated project and its dependencies before using it in
production.
