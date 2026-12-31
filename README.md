# SHIRA BLACK & WHITE

Website for hand-drawn pencil portraits. Runs fully locally: no Cloudflare account or API keys needed.

## Local startup (Windows 10, PowerShell)

Requires Node 22.19 or later. Run from the repository root.

```powershell
npm install
```
```powershell
npm run db:migrate:local
```
```powershell
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api/*` to the Worker on `127.0.0.1:8787`. `npm run dev` creates `backend/.dev.vars` from the example file if it is missing.

The migration also seeds the default configuration. `npm run db:seed:local` restores it if the row is missing, without overwriting edits.

Other commands: `npm run typecheck`, `npm run build`.

## Reset local data

All local D1 and R2 data lives in `backend/.wrangler/state`. Resetting deletes every local order, upload and config edit. Stop `npm run dev` first.

```powershell
Remove-Item -Recurse -Force backend\.wrangler\state
```
```powershell
npm run db:migrate:local
```

## Documentation

- [SPEC.md](SPEC.md): product rules and data model
- [TASKS.md](TASKS.md): phases and progress
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): system topology and pipelines
- [docs/HANDOFF.md](docs/HANDOFF.md): current state
