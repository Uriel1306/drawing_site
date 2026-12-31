# SHIRA BLACK & WHITE

Website for hand-drawn pencil portraits. Runs fully locally: no Cloudflare account or API keys needed.

## Local startup (Windows 10, PowerShell)

Requires Node 22.22 or later. Run from the repository root.

```powershell
npm install
```
```powershell
npm run db:migrate:local
```
```powershell
npm run gallery:import
```
```powershell
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api/*` to the Worker on `127.0.0.1:8787`. `npm run dev` creates `backend/.dev.vars` from the example file if it is missing.

After pulling changes that add a migration, run `npm run db:migrate:local` again. `npm run dev` also adds new settings to an existing `backend/.dev.vars`; restart it after editing that file.

The migration also seeds the default configuration. `npm run db:seed:local` restores it if the row is missing, without overwriting edits.

`gallery:import` fills the gallery from `seed/gallery/` and does nothing when it already has pairs.

Other commands: `npm test`, `npm run typecheck`, `npm run build`.

## Trying an order locally

Checkout leads to a mock payment page with a button for each outcome. The terminal prints a link to a preview of every email. The hourly job does not run by itself; run it once, or as if two hours had passed:

```powershell
npm run cron:local
```
```powershell
npm run cron:local -- --hours=2
```

## Admin

Open <http://localhost:5173/admin>. The local email and password are in `backend/.dev.vars.example`; they are refused outside local. For production, this prints a value for `ADMIN_PASSWORD_HASH`:

```powershell
npm run admin:hash-password
```

## Reset local data

All local D1 and R2 data lives in `backend/.wrangler/state`. Resetting deletes every local order, upload, gallery pair and config edit. Stop `npm run dev` first.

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
