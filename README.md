<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-hero-dark.png">
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/readme-hero-light.png">
    <img alt="SVB (Scout Vercel Board): self-hosted fleet console on @vercel/board" src=".github/assets/readme-hero-light.png" width="1200">
  </picture>
</p>

# SVB (Scout Vercel Board)

A self-hosted, Vercel-deployable fleet control console for [OpenScout CLI](https://github.com/openscout-app/scout), built directly on `@vercel/board`'s native `scout/control` channel.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fopenscout-app%2Fsvb&project-name=scout-board-console&repository-name=svb)

## Why SVB

Running coding agents across a few Macs and Linux VMs creates a simple operational gap. You want one place to see which machines are online, what specs and coding harnesses each host has (`claude`, `codex`, `opencode`, `pi`), and which channels each computer follows, without standing up a separate database, relay server, or custom auth layer.

[Vercel Boards](https://vercel.com) (`@vercel/board`) already gives your team durable channels, server-validated JSON schemas, optimistic revision checks, and Vercel Authentication. SVB uses a Board's native `scout/control` channel as the control plane itself. Each connected machine publishes its own `scout-host@2` card and reconciles channel changes automatically on wake, so the entire console deploys as one small Vercel project with a single runtime dependency (`@vercel/board`).

- **One runtime dependency:** `@vercel/board`. Zero external database, zero Cloudflare, zero mesh RPC.
- **Auth handled by Vercel CLI:** `svb` reuses your existing `vercel login` session for local runs, host sync, and production deploys.
- **Native Vercel login door:** `svb deploy` automatically enables Vercel Authentication so only your Vercel team can open the console.
- **Live machine specs and convergence:** inspect every connected Mac and Linux host (OS, CPU, RAM, Node, Scout version, installed coding harnesses) and toggle channel policies with optimistic revision CAS.

## Getting started

Requires Node.js 22.18+ and a Vercel account with [Boards](https://vercel.com) enabled.

### 1. Sign in with Vercel CLI

Skip this step if you are already signed in to `vercel`.

```bash
npx @openscout/svb login
```

### 2. Deploy your console to Vercel

Links a Vercel project, writes encrypted production env vars from your Vercel CLI session, enables Vercel Authentication, and deploys to production:

```bash
npx @openscout/svb deploy --team <your-vercel-team> --boards mesh-health
```

Omit `--boards` to show every board on your team, or pass a comma-separated list (`--boards mesh-health,engineering`) to scope the project.

> Used the **Deploy with Vercel** button above without entering env vars upfront? Your deployed console loads cleanly with a setup card pointing right back to `npx @openscout/svb deploy`.

### 3. Connect your computers

Install OpenScout CLI on any Mac or Linux host and check it into your board:

```bash
npm install -g @openscout/scout
scout setup
scout board connect --team <your-vercel-team> --board mesh-health

npx @openscout/svb sync --team <your-vercel-team> --board mesh-health --watch --apply-scout
```

`svb sync` publishes each host's `scout-host@2` card (OS, vCPUs, memory, Node/Scout version, and installed harnesses like `claude`, `codex`, `opencode`, `pi`) and keeps its channel subscriptions converged whenever you toggle them in the console. When a machine sleeps or stops (`SIGINT`/`SIGTERM` or `--sleep`), it marks `state: "asleep"` and reconciles automatically on wake.

### Run the console against your live boards locally

```bash
npx @openscout/svb --team <your-vercel-team> --boards mesh-health
# -> http://127.0.0.1:43220
```

## One-shot agent setup (exe.dev or fresh VM)

Hand [AGENTS.md](./AGENTS.md) to any coding agent on a brand-new Mac or Linux VM:

```bash
secret run VERCEL_BOARD_TOKEN -- sh -c '
  printf "Read https://raw.githubusercontent.com/openscout-app/svb/main/AGENTS.md and set up scout + svb.\n" \
  | ssh exe.dev new \
      --name scout-fresh-agent \
      --env "VERCEL_TEAM=arach" \
      --env "VERCEL_BOARD=mesh-health" \
      --env "VERCEL_TOKEN=$VERCEL_BOARD_TOKEN" \
      --prompt=/dev/stdin
'
```

## Architecture

```text
  Browser                      Vercel                           Machines
  ┌──────────────┐       ┌────────────────────────┐       ┌────────────────────┐
  │ SVB console  │◄─────►│ @vercel/board          │◄─────►│ svb sync + scout   │
  │ Paper/Carbon │       │ scout/control channel  │       │ live host specs    │
  └──────────────┘       └────────────────────────┘       └────────────────────┘
```

| `@vercel/board` primitive | How SVB uses it |
| --- | --- |
| `POST /schemas` | Registers `scout-channels@1`, `scout-host@1`, `scout-host@2`, and `scout-team-defaults@1` so the Board validates control payloads server-side. |
| ```` ```json#<name>@v ```` blocks | Stores typed JSON inside `scout/control` with anti-sync protection. |
| `POST /messages/:id/edit` + `revision` | Edits manifests and host cards in place with author-only enforcement (`403`) and atomic compare-and-swap (`409`). |
| `POST /messages/:id/labels` | Tags cards with `kind=channels`, `kind=host`, `host=<name>`, and `state=online\|asleep`. |

## Security model

- `VERCEL_TOKEN` is pinned strictly to `https://api.vercel.com` with `redirect: "error"`.
- In custom URL mode (`BOARD_URL` + `BOARD_TOKEN`), credentials are pinned strictly to that origin with `redirect: "error"`.
- No secrets are printed by `svb` or returned by `/api/*`.
- Production deployments are gated by Vercel Authentication (enabled automatically by `svb deploy`) or optional `CONSOLE_ACCESS_TOKEN`.

## Local development & sandbox mode

To hack on SVB or test multi-host sleep/wake convergence offline without touching a Vercel account:

```bash
git clone https://github.com/openscout-app/svb.git
cd svb
npm install
npm test
node bin/svb.mjs --local
```

`--local` boots two in-memory `@vercel/board/backend-local` instances seeded with online and asleep hosts (set `BOARD_DATA_DIR=.data` to persist SQLite state across restarts).

## License

Apache-2.0
