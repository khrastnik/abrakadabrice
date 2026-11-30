# Abrakadabrica – PRD v1 (tehnični izvleček)

Izvleček prvotnega PRD (ChatGPT, nov. 2026), na katerega se sklicujeta `docs/PLAN.md` („PRD 6.3“, „PRD 6.4“) in `docs/PRD.md` („13 tabel iz v1“). **Ob razhajanju velja `docs/PRD.md` (v2.x).** Produktni del v1 (onboarding v več korakih, TTS, starost in interesi) je v v2 nadomeščen in tu ni ponovljen.

## 6.1 Tehnološki stack

| Sloj             | Tehnologija                        | Namen                              |
| ---------------- | ---------------------------------- | ---------------------------------- |
| Backend in splet | Next.js 14+ App Router, TypeScript | API, webhooki, predvajalnik, admin |
| Hosting          | Vercel                             | gostovanje                         |
| Baza             | Supabase PostgreSQL                | vsi podatki, vir resnice           |
| Datoteke         | Supabase Storage                   | zvok                               |
| Messaging        | Meta WhatsApp Cloud API            | onboarding, dostava                |
| AI               | model prek lastnega adapterja      | planiranje, pisanje, preverjanje   |
| Scheduler        | Supabase Cron ali Vercel Cron      | sprožanje opravil                  |
| Queue            | PostgreSQL tabela `jobs`           | zanesljivo izvajanje opravil       |
| Plačila          | Stripe, kasneje                    | naročnine                          |
| Monitoring       | Sentry                             | napake                             |
| Analitika        | PostHog                            | uporaba, konverzije                |

Dolga opravila se razdelijo na manjše jobe; Vercel funkcije niso za dolgotrajno delo.

## 6.2 Arhitektura

WhatsApp uporabnik → Next.js API / webhooki (podpis, deduplikacija) → aplikacijski servisi (onboarding, profili, privolitve, urniki, zgodbe, dostava) → Supabase (baza, storage, RLS) + čakalna vrsta jobov → cevovod zgodb → shramba zvoka → WhatsApp API (odobrena predloga) → mobilni predvajalnik.

## 6.3 Organizacija kode

```
abrakadabrica/
├── app/
│   ├── (public)/        page.tsx, privacy/, terms/
│   ├── player/[token]/
│   ├── admin/
│   └── api/             webhooks/whatsapp/, jobs/, internal/
├── src/
│   ├── modules/         onboarding, parents, children, story-worlds, stories,
│   │                    audio, delivery, subscriptions, analytics
│   ├── infrastructure/  supabase, whatsapp, ai, tts, payments
│   ├── jobs/
│   ├── shared/
│   └── config/
├── supabase/            migrations/, seed.sql, functions/
└── tests/
```

Vsak modul sledi vzorcu: Component / Route → Application Service → Repository Interface → Infrastructure Implementation → Supabase / zunanji API. Nihče ne kliče Supabase ali zunanjih API-jev neposredno iz poljubnega dela aplikacije.

## 6.4 Osnovni podatkovni model (13 tabel)

| Tabela               | Namen                                | Ključna polja                                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parents`            | starši, številke, status             | id, phone_e164, display_name, timezone, onboarding_status, account_status, created_at, updated_at                                                                                                                                                               |
| `children`           | otroški profili                      | id, parent_id, nickname, age_group, is_active, created_at, updated_at                                                                                                                                                                                           |
| `story_preferences`  | interesi, starost, izključene teme   | id, child_id, interests JSONB, excluded_topics JSONB, preferred_style, target_duration_seconds, preferred_voice, updated_at                                                                                                                                     |
| `story_worlds`       | svetovi in kontinuiteta              | id, child_id, name, description, canon JSONB, characters JSONB, current_state JSONB, active, created_at, updated_at                                                                                                                                             |
| `stories`            | besedila pravljic                    | id, child_id, story_world_id, episode_number, title, body, summary, continuity_state JSONB, status, target_duration_seconds, actual_duration_seconds, model_provider, model_name, prompt_version, quality_result JSONB, scheduled_for, published_at, created_at |
| `story_audio`        | zvok in metapodatki                  | id, story_id, storage_path, provider, voice_id, format, duration_seconds, file_size_bytes, content_hash, status, created_at                                                                                                                                     |
| `delivery_schedules` | čas in pogostost dostave             | id, parent_id, child_id, local_time, timezone, active_days, is_active, paused_until, created_at, updated_at                                                                                                                                                     |
| `delivery_logs`      | evidenca pošiljanja                  | id, parent_id, child_id, story_id, scheduled_for, channel, delivery_method, provider_message_id, status, error_code, attempts, created_at, sent_at, delivered_at                                                                                                |
| `message_events`     | WhatsApp webhook dogodki             | (v2: direction, type, template_name, wamid, status, error_code, pricing_category, billable)                                                                                                                                                                     |
| `jobs`               | čakalna vrsta                        | id, job_type, payload JSONB, status, scheduled_at, locked_at, locked_by, attempts, max_attempts, last_error, idempotency_key, created_at                                                                                                                        |
| `subscriptions`      | trial in naročnine                   | —                                                                                                                                                                                                                                                               |
| `consent_logs`       | dokazi o privolitvah (ločena tabela) | id, parent_id, channel, consent_type, granted, consent_text, consent_version, source, created_at, revoked_at                                                                                                                                                    |
| `player_tokens`      | dostop do predvajalnika              | (v2: token_hash, story_id, child_id, expires_at, last_used_at)                                                                                                                                                                                                  |

## 6.5 Podatkovna varnost

- Vse tabele z uporabniškimi podatki imajo `parent_id`.
- RLS preprečuje dostop do podatkov drugih staršev; admin dostop je ločen in omejen.
- `service_role` ključ nikoli v brskalniku.
- Zvok v zasebnem bucketu; predvajalnik prek varnega žetona.
- Webhooki preverjajo Meta podpis; dogodki se deduplicirajo po ID-ju ponudnika.
- V logih ne hranimo celotnih pogovorov, če niso potrebni.

## 6.6 Scheduler in jobi

Jobi: `prepare_story`, `generate_story`, `review_story`, `generate_audio`, `send_story_template`, `process_whatsapp_webhook`, `retry_delivery`, `cleanup_expired_tokens`, `update_story_world`. Vsak job je idempotenten. Urniki uporabljajo `Europe/Ljubljana`, ne fiksnega UTC odmika.

## 6.7 API-ji

`GET/POST /api/webhooks/whatsapp`, `POST /api/v1/onboarding/start|complete`, `GET /api/v1/profile`, `PATCH /api/v1/children/:id`, `PATCH /api/v1/schedules/:id`, `POST /api/v1/schedules/:id/skip|pause|resume`, `POST /api/v1/stories/generate`, `GET /api/v1/stories/:id`, `GET /api/player/:token`, `GET /api/player/:token/audio`, `POST /api/internal/jobs/run`. Interni endpointi so zaščiteni; webhook odgovori takoj s 200, obdelava gre v job.
