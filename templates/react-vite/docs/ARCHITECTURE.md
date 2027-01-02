# Architecture

- `src/App.jsx` and `src/main.jsx`: React application entry and initial screen.
- `src/lib/supabase.js`: browser-safe Supabase client setup.
- `src/styles.css`: application styles.
- `supabase/`: official Supabase CLI project configuration and reviewed SQL
  migrations; `supabase/functions/` is reserved for requirements-based
  server-side Edge Functions.
- `.github/copilot-instructions.md`: repository-specific guidance for GitHub
  Copilot Agent.
- `docs/`: requirements, security constraints, and integration setup.

The scaffold intentionally leaves product data models and auth behavior for
review against the supplied requirements instead of generating speculative
tables or permissive policies.

Use `docs/DATABASE_DESIGN.md` to document proposed tables, relationships,
indexes, ownership, and RLS policies before writing reviewed migrations.
