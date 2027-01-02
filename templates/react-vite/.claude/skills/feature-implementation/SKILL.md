---
name: feature-implementation
description: Implement a project feature from its specification with focused React changes and verification.
---

1. Read `docs/PROJECT_SPEC.md` and inspect the existing implementation.
2. Break the requested feature into UI, data, and authorization behavior.
   Clarify missing security-sensitive requirements rather than guessing.
3. Make the smallest accessible change that follows the current JavaScript and
   CSS patterns. Keep secrets and service-role credentials out of browser code.
4. Add focused tests for introduced behavior and run the relevant tests and
   production build.
5. Summarize changed files, verification results, assumptions, and any
   authorization or setup still required.
