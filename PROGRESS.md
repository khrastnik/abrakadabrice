# Napredek

Zapis, kje je agent ostal. Nova seja: „nadaljuj iz PROGRESS.md“.

## Fake adapterji (manjkajoči ključi)

| Ključ                       | Stanje                | Posledica                                                         |
| --------------------------- | --------------------- | ----------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`         | manjka                | AI osnutki uporabljajo `FakeLlmClient` (deterministično besedilo) |
| `OPENAI_API_KEY`            | manjka                | narek in zvočni komentarji uporabljajo `FakeTranscriptionClient`  |
| `SUPABASE_SERVICE_ROLE_KEY` | ni potreben do faze 6 | admin dela s svojo sejo (glej DECISIONS #5)                       |

## Faza 0 — Ogrodje

V teku.
