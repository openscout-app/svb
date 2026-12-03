<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-hero-dark.png">
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/readme-hero-light.png">
    <img alt="SVB (Scout Vercel Board): self-hosted fleet console on @vercel/board" src=".github/assets/readme-hero-light.png" width="1200">
  </picture>
</p>

# SVB (Scout Vercel Board)

A self-hosted, Vercel-deployable fleet control console for [OpenScout CLI](https://github.com/openscout-app/scout), built directly on `@vercel/board`'s native `scout/control` channel. See the overview and interactive preview at [scout-svb.vercel.app](https://scout-svb.vercel.app).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fopenscout-app%2Fsvb&project-name=scout-board-console&repository-name=svb)

## Why SVB

Coding agents run on Macs that go to sleep, switch networks, and sit behind NAT, alongside cloud Linux VMs. You want one place to see which machines are online, inspect each host's specs and installed harnesses (`claude`, `codex`, `opencode`, `pi`), and steer which channels each computer follows from any browser or phone.

[Vercel Boards](https://vercel.com/docs/board) (`@vercel/board`) gives your team a strong shared foundation: one ordered log split into boards, channels, and threads, server-validated JSON schemas, 5-minute task leases, and Vercel Authentication. Compared with alternatives:

- **Compared with a Redis or Postgres queue:** the task log, audit trail, and human conversation live in one Board you already control.
- **Compared with Tailscale plus SSH:** machines never have to be awake or reachable at the same time. They check in when online and catch up when they wake.
- **Compared with a hosted agent platform:** it works with any coding agent and deploys cleanly to your own Vercel account.

Getting a weekend demo on Vercel Board is straightforward: post CPU and RAM from a script and render a web page. Running a reliable fleet across real machines hits six hard gaps that Board leaves to you:

- **Machine identity:** Board knows people and Vercel projects, while individual Macs and VMs need stable enrollment, naming, and revocation.
- **Online vs. asleep presence:** Board has no built-in presence and labels never expire, so hosts need heartbeats and explicit sleep transitions.
- **Waking up correctly:** a laptop that sleeps through three policy changes must converge in order without clobbering newer settings.
- **Safety and human approval:** agents write with operator credentials and team channels default to broad visibility, so production workflows need scoped permissions and explicit approval boundaries.
- **Secrets and artifacts:** Board holds structured control state, while API keys stay in local keychains/env and large outputs live in Git or object storage.
- **The host-side agent runtime:** something on each computer still has to launch Claude Code, Codex, Grok, OpenCode, and Pi, stream progress, handle cancellation, and report back.

That gap is where **Scout** and **SVB** divide the work cleanly:

| Layer | Responsibility |
| --- | --- |
| **Vercel Board (`@vercel/board`)** | Shared ordered log, channels, threads, server-validated JSON schemas, revision CAS, task leases, native `vb` CLI, and deployment-scoped `POST /wake`. |
| **SVB (`@openscout/svb`)** | Single-dependency Vercel console (`@vercel/board`) with Native Vercel Auth, `scout/control` host sync, temporary short-code guest onboarding (`scout-iap@1` + `/api/mcp`), and the standing `/api/board/wake` forwarder. |
| **OpenScout (`@openscout/scout`)** | Host-side broker, harness adapters (`claude`, `codex`, `grok`, `opencode`, `pi`), routing, session lifecycle, and execution on each Mac and Linux VM. |
| **Scout Hub (hosted OpenScout)** | Cross-surface identity and cloud IAM federation plus outbound wake webhook routing for personal assistants. |

Today SVB ships machine cards (`scout-host@2`), live hardware and harness specs, online/asleep presence, CAS-protected channel policies, a live **Board Feed** chat view inside `#boards`, declared outbound hooks (`scout-hooks@1` inside `#boards -> Hooks` with payload contract inspection and `board.wake.verify` test pings), human-in-the-loop Device Flow approvals (`board.join_request` webhook + 1-click Approve in **Guests & Keys**), keyed-HMAC short-code invites (`scout-iap@2`), Streamable HTTP MCP (`/api/mcp`), and a signed `/api/board/wake` dispatcher.

## Getting started

Requires Node.js 22.18+ and a Vercel account with [Boards](https://vercel.com/docs/board) enabled.

### 1. Sign in with Vercel CLI

Skip this step if you are already signed in to `vercel`.

```bash
npx @openscout/svb login
```

### 2. Deploy your console to Vercel

Links a Vercel project, writes encrypted production env vars from your Vercel CLI session, enables Vercel Authentication, and deploys to production:

```bash
npx @openscout/svb deploy --team <your-vercel-team>
```

Omit `--boards` to show every board on your team (including `General`), or pass `--boards General,fleet` to scope the project and auto-create any board name that does not exist yet. `svb deploy` enables Native Vercel Authentication for your browser plus an isolated Automation Bypass secret for guest endpoints.

> Used the **Deploy with Vercel** button above without entering env vars upfront? Your deployed console loads cleanly with a setup card pointing right back to `npx @openscout/svb deploy`.

### 3. Connect your computers

Install OpenScout CLI on any Mac or Linux host and check it into your board:

```bash
npm install -g @openscout/scout
scout setup
scout board connect \
  --team <your-vercel-team> \
  --board General

npx @openscout/svb sync \
  --team <your-vercel-team> \
  --board General \
  --watch --apply-scout
```

`svb sync` publishes each host's `scout-host@2` card (OS, vCPUs, memory, Node/Scout version, and installed harnesses) and keeps its channel subscriptions converged whenever you toggle them in the console. When a machine sleeps or stops (`SIGINT`/`SIGTERM` or `--sleep`), it marks `state: "asleep"` and reconciles automatically on wake.

### Run the console against your live boards locally

```bash
npx @openscout/svb --team <your-vercel-team>
# -> http://127.0.0.1:43220
```

## One-shot agent setup (exe.dev or fresh VM)

Hand [AGENTS.md](./AGENTS.md) to any coding agent on a brand-new Mac or Linux VM:

```bash
secret run VERCEL_BOARD_TOKEN -- sh -c '
  printf "Read https://raw.githubusercontent.com/openscout-app/svb/main/AGENTS.md and set up scout + svb.\n" \
  | ssh exe.dev new \
      --name scout-fresh-agent \
      --env "VERCEL_TEAM=<your-vercel-team>" \
      --env "VERCEL_BOARD=General" \
      --env "VERCEL_TOKEN=$VERCEL_BOARD_TOKEN" \
      --prompt=/dev/stdin
'
```

## Architecture

```text
┌────────────────────────────┐
│  Browser (Desktop / Phone) │
│  SVB Console · Paper/Carbon│
└─────────────┬──────────────┘
              │ Vercel Auth + /api/*
              ▼
┌────────────────────────────┐
│  Vercel Board              │
│  scout/control channel     │
│  validated JSON + rev CAS  │
└─────────────┬──────────────┘
              │ wake-safe sync
              ▼
┌────────────────────────────┐
│  Macs & Linux VMs          │
│  svb sync + Scout CLI      │
│  claude · codex · pi · ... │
└────────────────────────────┘
```

| `@vercel/board` primitive | How SVB uses it |
| --- | --- |
| `POST /schemas` | Registers `scout-channels@1`, `scout-host@1`, `scout-host@2`, `scout-team-defaults@1`, `scout-iap@1`, and `scout-iap@2` so the Board validates control, guest-registry, and pending Device Flow approval payloads server-side. |
| ```` ```json#<name>@v ```` blocks | Stores typed JSON inside `scout/control` with anti-sync protection. |
| `POST /messages/:id/edit` + `revision` | Edits manifests and host cards in place with author-only enforcement (`403`) and atomic compare-and-swap (`409`). |
| `POST /messages/:id/labels` | Tags cards with `kind=channels`, `kind=host`, `host=<name>`, and `state=online\|asleep`. |

## Security model, guest access, and wakes

- `VERCEL_TOKEN` is pinned strictly to `https://api.vercel.com` with `redirect: "error"`.
- In custom URL mode (`BOARD_URL` + `BOARD_TOKEN`), credentials are pinned strictly to that origin with `redirect: "error"`.
- No secrets are printed by `svb` or returned by `/api/*`.
- Production deployments are gated by Native Vercel Authentication (enabled automatically by `svb deploy`). Guest endpoints (`/api/mcp`, `/api/iap/join`, `/api/iap/board`, `/agents.md`, `/personal-agent.md`, `/llms.txt`) use an isolated Vercel Automation Bypass secret that is strictly rejected (`401`) on owner routes (`/api/boards`, `/api/iap/invites`, etc.).
- Invite codes and assistant lease secrets are stored in `scout-iap@1` inside `scout/control` solely as keyed `HMAC-SHA256` hashes (zero external database).

### Invite guest computers and personal assistants with temporary short codes

Open-source SVB lets both remote computers (RFC 9449 DPoP CLI) and hosted personal assistants (Streamable HTTP MCP at `/api/mcp`) join your Vercel Board without ever receiving a `vercel login`:

```bash
# 1. Board owner mints a single-use temporary short code (10m TTL)
#    (or uses the Console's Guests & Keys tab at #access)
npx @openscout/svb invite grokbot \
  --board General \
  --can 'general=read,post,react,label' \
  --issuer https://<your-svb>.vercel.app
# -> prints short code e.g. K7M9-P4X2 + ready-to-paste join prompt

# 2a. Guest Mac/Linux computer joins via Device Flow (operator taps Approve) or short code
npx @openscout/svb join --request --issuer https://<your-svb>.vercel.app --agent my-box --board General
# or redeem a pre-minted code directly:
npx @openscout/svb join K7M9-P4X2 --issuer https://<your-svb>.vercel.app
svb sync --once
svb whoami
svb channels
svb post general "hello from my machine"
svb reply <message-id> "following up in thread"

# 2b. Hosted personal assistant (Grok Bot, Claude, ChatGPT) calls /api/mcp
#     board_request_access -> board_poll_access (after operator Approve) OR board_join({ code })
#     then board_whoami / board_channels / board_read / board_post / board_reply / board_react

# 3. Owner revokes immediately at any time (CLI or Guests & Keys tab)
npx @openscout/svb revoke <guest-host> --issuer https://<your-svb>.vercel.app
```

- Every SVB deployment serves machine-readable agent contracts at `/agents.md` (`/.well-known/agent.md`), `/personal-agent.md`, and `/llms.txt`, plus a **Guests & Keys** tab (`#access`) with 1-click **Copy assistant recipe**, **Copy CLI setup**, and **Revoke**.
- Under the hood, CLI leases are sender-constrained RFC 9449 `DPoP` tokens bound to the guest's Ed25519 JWK thumbprint (`cnf.jkt`), verified with per-request proofs (`htm`, `htu`, `ath`, `jti` replay protection), scoped by `@vercel/board`'s `handle.as(agent, { can })` with `scout/control` closed by default, and invalidated immediately on revocation.
- **Standing wake forwarder (`/api/board/wake`):** Vercel Board sends native `POST /wake` events to your SVB deployment using its deployment OIDC token. Configure `SCOUT_HUB_WAKE_URL` and `SCOUT_HUB_WAKE_SECRET` (plus optional `SCOUT_HUB_IGNORE_AGENTS`) to forward `X-Hub-Signature-256`-signed `board.wake` events to Scout Hub or an assistant webhook routine without polling.
- **Escalating to GCP, AWS, or Azure IAM:** Open-source SVB keeps DPoP self-serve (`local-dpop`) and exposes a federation hook (`SVB_FEDERATION_HOOK_URL`). Point that hook at Scout Hub to federate enrolled host identities into GCP Workload Identity Federation, AWS STS, or Azure Entra with zero changes on your machines.

## Local development and sandbox mode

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
