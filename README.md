# Abrakadabrica

Vsak večer nova 5-minutna zvočna pravljica za otroke 3–7 let, dostavljena staršem po WhatsAppu.

Stack: Next.js (App Router, TypeScript) · Supabase (Postgres, Storage, pg_cron) · Vercel · WhatsApp Cloud API.

## Dokumentacija

- [`docs/PRD.md`](docs/PRD.md) – podroben opis izdelka (vir resnice)
- [`docs/PLAN.md`](docs/PLAN.md) – fazni načrt implementacije 0–9
- [`docs/DESIGN.md`](docs/DESIGN.md) – zasloni in vizualni sistem
- [`docs/prototype/index.html`](docs/prototype/index.html) – klikljiv prototip
- [`CLAUDE.md`](CLAUDE.md) – navodila za agenta

## Zagon agenta

1. Pripravi račune in ključe iz tabele »Kaj moraš pripraviti ti« v `docs/PLAN.md` in jih vpiši v `.env.local` (se ne commita).
2. Zaženi Claude Code nad tem repozitorijem s promptom iz `docs/PLAN.md` (razdelek »Kako zagnati avtonomno izvedbo«).

Status gradnje: še ni začeta (faza 0).
