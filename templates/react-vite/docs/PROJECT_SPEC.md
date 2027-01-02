# Project specification

## Description

{{PROJECT_DESCRIPTION}}

## Desired features

{{FEATURES_SPEC}}

## Data model status

No database schema or authentication requirements have been inferred from the
feature names. Before implementation, document table ownership, relationships,
authentication needs, and read/write access for each user role. Review the
resulting design, then add RLS-protected migrations under
`supabase/migrations/`.

## Open decisions

- Confirm user roles, data ownership, and whether authentication is required.
- Identify any external integrations and required authorization.
- Review the proposed data model and row-level access policies before applying
  migrations.
