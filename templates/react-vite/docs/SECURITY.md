# Security

- Keep local credentials in `.env.local`; it is ignored by Git. Commit only
  empty placeholders from `.env.example`.
- Vite exposes `VITE_*` variables in browser bundles. Only the Supabase project
  URL and publishable/anon key belong there. Never put a Supabase
  `service_role` key or other secret in a `VITE_*` variable.
- Enable row-level security on every user-data table and add least-privilege
  policies before using it. Do not treat the anon key as authorization.
- Review SQL, access rules, and migrations before applying changes to any
  database. Do not run destructive migrations without explicit approval.
- Do not publish, deploy, create paid resources, or store access tokens in the
  repository without explicit authorization.
- Do not log credentials or include them in issues, prompts, or generated
  documentation.

For local development, copy `.env.example` to `.env.local` and supply only
public browser configuration. Keep any administrative credentials in a
separately secured server-side environment that is not part of this frontend.
