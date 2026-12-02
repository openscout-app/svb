# Agent Setup Contract: OpenScout + SVB (Scout Vercel Board)

Follow this contract to set up a brand-new user on a fresh machine (macOS or Linux) with OpenScout CLI and a standalone SVB console deployed on Vercel.

Do **not** clone the full OpenScout monorepo or install Cloudflare tools. SVB is a standalone package whose only runtime dependency is `@vercel/board`.

## 0. Security & Credential Rules

- Never print, echo, log, or commit `VERCEL_TOKEN`, `VERCEL_BOARD_TOKEN`, `BOARD_TOKEN`, or `CONSOLE_ACCESS_TOKEN`.
- Prefer Vercel CLI authentication (`vercel login` / `svb login`). If neither a Vercel CLI session nor `VERCEL_TOKEN` + `VERCEL_TEAM` is available, ask the user to run `vercel login` (or provide `VERCEL_TEAM` + `VERCEL_TOKEN` once).
- Store any local `.env` file with `chmod 600` (`umask 077`).

## 1. Ensure Node.js 22.18+

Check `node -v`. If missing or older than `22.18.0`:
- On Linux (`x86_64`): install the official Node 22 LTS binary into `~/.local`:
  ```bash
  mkdir -p ~/.local
  curl -fsSL https://nodejs.org/dist/v22.22.0/node-v22.22.0-linux-x64.tar.xz | tar -xJ -C ~/.local --strip-components=1
  export PATH="$HOME/.local/bin:$PATH"
  ```
- On macOS: install via `brew install node@22` or `fnm install 22`.

## 2. Install OpenScout CLI (`scout`)

```bash
npm install -g @openscout/scout
scout --version
scout setup --source-root "$HOME"
```

## 3. Fetch & Verify SVB

```bash
git clone https://github.com/openscout-app/svb.git "$HOME/svb"
cd "$HOME/svb"
npm install
npm test
```

Verify `npm test` passes before connecting live credentials.

## 4. Deploy to Vercel (handled by Vercel CLI)

If running interactively on a developer machine:

```bash
cd "$HOME/svb"
node bin/svb.mjs login
node bin/svb.mjs deploy --team "$VERCEL_TEAM" ${VERCEL_BOARD:+--boards "$VERCEL_BOARD"}
```

If running non-interactively on a headless VM with `VERCEL_TOKEN` and `VERCEL_TEAM` already injected:

```bash
cd "$HOME/svb"
node bin/svb.mjs deploy \
  --project "${VERCEL_PROJECT:-scout-board-console}" \
  --team "$VERCEL_TEAM" \
  ${VERCEL_BOARD:+--boards "$VERCEL_BOARD"}
```

`svb deploy` automatically links the project, configures encrypted production env vars (`VERCEL_TOKEN`, `VERCEL_TEAM`, optional `VERCEL_BOARDS`), enables Vercel Authentication (`ssoProtection: { deploymentType: "all" }`), and deploys to production.

## 5. Check This Machine Into `scout/control`

```bash
cd "$HOME/svb"
node bin/svb.mjs sync --team "$VERCEL_TEAM" --board "${VERCEL_BOARD:-General}" --once --apply-scout
```

Optionally install a background `systemd --user` service running `--watch --apply-scout` so this machine continuously stays converged with channel toggles made in the console.

## 6. Verify & Report Back

Report back to the user:
- The live Vercel Console URL (and whether Vercel Authentication is active).
- Which boards are connected and which board this machine checked into.
- Any friction or warnings encountered.
- Never include any secret or token value in the report.
