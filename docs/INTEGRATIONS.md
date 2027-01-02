# Integration boundaries

| Integration | Prepared in the scaffold | Requires user action |
| --- | --- | --- |
| GitHub Copilot | Copilot SDK coding-agent session via `devfactory copilot run`; `.github/copilot-instructions.md`, requirements, architecture, and task files via `devfactory copilot prepare` | Authenticate through a supported Copilot runtime credential; approve each requested tool permission |
| Supabase | `devfactory supabase status/install/login/link/create/migration/design/push` | Install/authenticate, select an organization/project, review schema and SQL, confirm hosted writes |
| Git | Git initialization during scaffold | Configure identity; review all staged files before the approved initial commit |
| GitHub | `devfactory github status/publish` uses authenticated `gh` | Authenticate, confirm private/public visibility, approve commit/repository creation and push |
| Vercel | `devfactory vercel status/install/login/link/env/build/deploy` uses the official CLI | Install/authenticate, select project, enter variable values in CLI, approve production deployment |
| Claude Code (optional) | Legacy `devfactory claude` commands and generated compatibility files | Install/authenticate only if choosing to use the optional legacy integration |

The CLI reports provider checks based on real command exit codes. A successful
command is reported only after it exits successfully; a user must still verify
external project state. The CLI never bypasses official permissions or
confirmation prompts and never passes credentials as process arguments.

## GitHub Copilot

The generated project includes repository instructions and planning files for
Copilot Agent. Run `devfactory copilot status` to check those files and whether
the GitHub CLI reports an authenticated session. That command cannot verify
Copilot entitlement or VS Code extension sign-in. Run
`devfactory copilot prepare` to add missing files; existing files are preserved.
Run `devfactory copilot run "<prompt>"` to send a task to the official
`@microsoft/copilot-sdk` coding-agent runtime, scoped to the current directory.
The current terminal directory is captured when DevFactory starts. Use
`devfactory copilot run --cwd <directory> "<prompt>"` to select another project
directory explicitly.
The SDK uses its supported runtime authentication methods; no token is passed
as a command-line argument. DevFactory asks for explicit approval before each
requested tool permission, grants approvals only once, and requires a distinct
confirmation phrase for sandbox bypasses. It waits for permission, tool, and
assistant activity to finish, while reporting runtime failures and timing out
when the session is inactive. The default `devfactory workflow` still only
prepares the project and runs its tests and build; it does not call an AI model.
