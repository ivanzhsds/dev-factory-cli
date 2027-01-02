# Supabase Edge Functions

Implement server-only integrations under this directory when product
requirements need trusted backend behavior, such as privileged operations or
third-party API calls.

- Authenticate requests and validate authorization in each function; do not
  trust a browser-supplied user ID.
- Keep secrets in Supabase's function-secret storage or an ignored local env
  file. Never use `VITE_*` for secrets or expose a `service_role` key in React.
- Review function access rules and tests before deploying.
- DevFactory does not generate a generic endpoint. Design functions from the
  actual requirements, then deploy only after explicit authorization.
