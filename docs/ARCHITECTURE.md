# DevFactory architecture

The CLI runs on Node.js 20.19+ and uses only Node.js built-ins. The `create`
command gathers project requirements, validates the requested name and target,
renders `templates/react-vite`, and optionally initializes Git and runs npm
install in the newly created project.

Provider integrations live in `src/integrations/`. They call official CLIs
using argument arrays (never shell-interpolated commands), check installation
and authentication before external actions, and request typed interactive
approval before hosted writes. `src/lib/process.js`, `confirm.js`, and
`project.js` centralize process execution, approval, and project validation.

## Repository layout

- `bin/`: executable entry point.
- `src/cli.js`: command routing.
- `src/commands/`: CLI commands.
- `src/lib/`: argument parsing and shared CLI utilities.
- `src/integrations/`: Copilot preparation, optional Claude compatibility,
  Supabase, GitHub, and Vercel command adapters.
- `templates/react-vite/`: source files for generated applications.
- `tests/`: Node.js built-in test runner tests.
- `docs/`: CLI design and integration documentation.

Generated applications include React, Vite, JavaScript, modern CSS,
`@supabase/supabase-js`, Supabase CLI configuration, GitHub Copilot
instructions, requirements, architecture and agent tasks, Vitest/Testing
Library, Git ignore rules, and Vercel build configuration. Legacy Claude Code
files remain optional compatibility assets. The scaffold documents Supabase
Edge Functions for server-side behavior but does not add a generic backend
endpoint.

## Explicitly not automated

Feature text is saved as a project specification and Copilot Agent task list.
`devfactory supabase design` creates a requirements-based review worksheet;
Copilot Agent can use it to propose a concrete schema, but DevFactory never
infers or applies speculative SQL. Hosted project creation, migrations,
repository publication, and deployment call the official CLI only after
separate interactive approval. Provider authentication is kept in official
CLI-managed storage; DevFactory never saves tokens in project files.
