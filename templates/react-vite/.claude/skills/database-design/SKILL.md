---
name: database-design
description: Turn reviewed product requirements into a proposed Supabase data model and RLS-protected migrations.
---

1. Read `docs/PROJECT_SPEC.md`, relevant application flows, and existing
   migrations.
2. List the product rules and access patterns that are explicitly stated.
   Identify assumptions and ask for review when they affect ownership or
   access.
3. Propose normalized tables, keys, relationships, and indexes with a brief
   explanation before applying the design.
4. For every user-data table, enable row-level security and define least-
   privilege policies using verified identity and ownership rules. Do not
   create broad anonymous access policies to make a feature work.
5. Add reviewed SQL migrations and document how to validate them. Never apply
   migrations to a hosted database, modify external resources, or expose a
   service-role credential without explicit authorization.
