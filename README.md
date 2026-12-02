<p align="center">
  <img src=".github/assets/readme-hero.svg" alt="SVB — Scout Vercel Board, a self-hosted fleet console" width="1200">
</p>

# SVB (Scout Vercel Board)

Self-hosted, Vercel-deployable fleet control console for [OpenScout CLI](https://github.com/openscout-app/scout), powered by `@vercel/board`'s native `scout/control` channel.

- **One runtime dependency:** `@vercel/board`. Zero external database, zero Cloudflare, zero mesh RPC.
- **Vercel CLI handles auth:** run `svb login` (which delegates to `vercel login`) and `svb` reuses your Vercel CLI session for local dev, host sync, and production deploys.
- **Defer credentials until after install:** deploy first via the button below or `git clone`, then finish wiring credentials and Vercel Authentication in one command (`svb deploy`).
- **Instant zero-credential local mode:** run `npm run dev` (or `svb --local`) to boot real `@vercel/board/backend-local` instances with seeded online and asleep hosts in 1 second.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fopenscout-app%2Fsvb&project-name=scout-board-console&repository-name=svb)

## 1. Quickstart (handled by Vercel CLI)

Requires Node.js 22.18+ (`node:sqlite` for local `@vercel/board`).

```bash
# Try the local demo — no credentials required
npx @openscout/svb --local
# Open http://127.0.0.1:43220

# Or sign in and connect to your Vercel Board
npx @openscout/svb login
npx @openscout/svb --team <your-vercel-team> --boards mesh-health
```

## 2. Deploy to Vercel in one command

`svb deploy` uses your Vercel CLI session to link the project, push encrypted production env vars (`VERCEL_TOKEN`, `VERCEL_TEAM`, optional `VERCEL_BOARDS`), enable **Vercel Authentication** (the native "Log in with Vercel" door), and deploy to production:

```bash
npx @openscout/svb deploy --team <your-vercel-team> --boards mesh-health
```

If you used the **Deploy with Vercel** button above without entering environment variables up front, the deployed app shows a clean setup card with the exact Vercel CLI commands to finish connecting your team.

## 3. Connect computers with Scout CLI + `svb sync`

Install OpenScout CLI on any Mac or Linux machine:

```bash
npm install -g @openscout/scout
scout setup
scout board connect --team <your-vercel-team> --board "mesh-health"
```

Check the machine into `scout/control` (publishing live hardware specs, coding harnesses, and channel convergence automatically using your Vercel CLI login):

```bash
npx @openscout/svb sync --team <your-vercel-team> --board "mesh-health" --watch --apply-scout
```

When a machine sleeps or stops (`SIGINT`/`SIGTERM` or `--sleep`), it marks `state: "asleep"`. Any channel changes you toggle in the console while it is asleep are picked up automatically on wake.

## 4. One-shot autonomous agent install (exe.dev / fresh VM)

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

## How it works

```text
  Browser                     Vercel                         Machines
  ┌─────────────┐       ┌──────────────────────┐       ┌──────────────────┐
  │ SVB console │◄─────►│ @vercel/board        │◄─────►│ svb sync + Scout │
  │             │       │ scout/control        │       │ host state       │
  └─────────────┘       └──────────────────────┘       └──────────────────┘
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
- Production access is protected by Vercel Authentication (enabled automatically by `svb deploy`) or optional `CONSOLE_ACCESS_TOKEN`.

## License

Apache-2.0
