"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { EpisodeKind, RecordingTake } from "@/modules/episodes/types";
import { assembleEpisode, normalizeTo, TARGET_LUFS } from "@/modules/audio/assemble";
import { integratedLoudness } from "@/modules/audio/loudness";
import { highPass } from "@/modules/audio/filters";
import { analyzeTake, rateTake, type TakeMetrics } from "@/modules/audio/quality";
import { encodeMp3 } from "@/modules/audio/mp3";
import { decodeToMono } from "@/ui/studio/recorder-engine";
import { fmtTime } from "@/ui/use-media-recorder";
import { UploadAlert } from "@/ui/studio/upload-alert";
import { useUploadQueue } from "@/ui/studio/use-upload-queue";
import { selectTakeAction } from "../actions";
import { EpisodeKindSelect } from "../episode-kind";

type Take = RecordingTake & { url: string };
const SR = 48000;

export function PublishView(props: {
  episode: { id: string; title: string; kind: EpisodeKind };
  pilot: { published: boolean; taken: boolean };
  worldName: string;
  sections: { key: string; label: string }[];
  takes: Take[];
  narrators: string[];
}) {
  const { episode, sections, takes } = props;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [narrator, setNarrator] = useState(props.narrators.length === 1 ? props.narrators[0] : "");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; seconds: number; lufs: number } | null>(
    null,
  );

  // Posnetki, ki se v studiu niso naložili, se naložijo tudi od tu.
  const queue = useUploadQueue(episode.id, () => router.refresh());
  const pilotConflict = episode.kind === "pilot" && props.pilot.published;

  // Starejši posnetki nimajo shranjenih meritev: izmerimo jih v brskalniku.
  const [measured, setMeasured] = useState<Record<string, TakeMetrics>>({});
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const t of takes) {
        if (t.noiseDb != null || cancelled) continue;
        try {
          const data = await (await fetch(t.url)).arrayBuffer();
          const m = analyzeTake(await decodeToMono(data, SR), SR);
          if (!cancelled) setMeasured((x) => ({ ...x, [t.id]: m }));
        } catch {
          // meritev ni nujna
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [takes]);

  const current = (key: string) => takes.find((t) => t.sectionKey === key && t.isCurrent);
  const missing = sections.filter((s) => {
    const c = current(s.key);
    return !c || c.isStale;
  });

  /** Zlepi trenutne posnetke, normalizira na −16 LUFS in kodira MP3 mono 64 kbps. */
  const build = async () => {
    setStatus("Nalagam posnetke …");
    const parts = [];
    for (const s of sections) {
      const t = current(s.key)!;
      const data = await (await fetch(t.url)).arrayBuffer();
      // 80 Hz visokoprepustni filter odstrani ropot (ventilator, miza) pred lepljenjem.
      parts.push({ key: s.key, samples: highPass(await decodeToMono(data, SR), SR, 80) });
    }
    setStatus("Lepim in normaliziram …");
    await new Promise((r) => setTimeout(r, 0));
    const assembled = assembleEpisode(parts, SR);
    // MP3 pri 64 kbps odreže visoke frekvence; po kodiranju izmerimo in popravimo ciljno glasnost.
    let target = TARGET_LUFS;
    let mp3: Uint8Array = new Uint8Array();
    let lufs = -Infinity;
    for (let pass = 0; pass < 3; pass++) {
      setStatus(pass ? "Popravljam glasnost …" : "Kodiram MP3 …");
      await new Promise((r) => setTimeout(r, 0));
      mp3 = encodeMp3(normalizeTo(assembled, SR, target), SR, 64);
      const decoded = await decodeToMono(mp3.slice().buffer, SR);
      lufs = integratedLoudness(decoded, SR);
      const diff = TARGET_LUFS - lufs;
      if (!Number.isFinite(diff) || Math.abs(diff) < 0.4) break;
      target += diff;
    }
    setStatus(null);
    return {
      blob: new Blob([mp3 as BlobPart], { type: "audio/mpeg" }),
      seconds: assembled.length / SR,
      lufs,
    };
  };

  const doPreview = async () => {
    setError(null);
    try {
      const r = await build();
      if (preview) URL.revokeObjectURL(preview.url);
      setPreview({ url: URL.createObjectURL(r.blob), seconds: r.seconds, lufs: r.lufs });
    } catch (e) {
      setStatus(null);
      setError((e as Error).message);
    }
  };

  const publish = async () => {
    setError(null);
    try {
      const r = await build();
      setStatus("Objavljam …");
      const fd = new FormData();
      fd.append("audio", r.blob, "epizoda.mp3");
      fd.append("narrator", narrator);
      fd.append("durationS", String(r.seconds));
      const res = await fetch(`/api/admin/episodes/${episode.id}/publish`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Objava ni uspela");
      router.push(`/admin/pravljice/${episode.id}`);
      router.refresh();
    } catch (e) {
      setStatus(null);
      setError((e as Error).message);
    }
  };

  return (
    <div className="adm" style={{ display: "block" }}>
      <main className="adm-main" style={{ maxWidth: 980, margin: "0 auto" }}>
        <header className="adm-head">
          <div>
            <h1>Poslušanje in objava</h1>
            <p>
              {episode.title} · {props.worldName}
            </p>
          </div>
          <div className="row">
            <Link className="btn" href={`/admin/studio/${episode.id}`}>
              Nazaj v studio
            </Link>
            <Link className="btn" href={`/admin/pravljice/${episode.id}`}>
              Besedilo
            </Link>
          </div>
        </header>

        <UploadAlert
          error={queue.error}
          uploading={queue.uploading}
          onRetry={() => void queue.flush()}
        />

        {sections.map((s) => {
          const list = takes
            .filter((t) => t.sectionKey === s.key)
            .sort((a, b) => b.takeNo - a.takeNo);
          return (
            <section key={s.key} className="card card-pad" style={{ marginBottom: 10 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{s.label}</strong>
                <Link
                  className="btn"
                  style={{ height: 28 }}
                  href={`/admin/studio/${episode.id}?odsek=${s.key}`}
                  aria-label={`Ponovi odsek ${s.label}`}
                >
                  Ponovi odsek
                </Link>
              </div>
              {list.length === 0 ? <p className="err">Ni posnetka.</p> : null}
              {list.map((t) => (
                <div
                  key={t.id}
                  className="row"
                  style={{ marginTop: 6 }}
                  data-testid={`take-${s.key}-${t.takeNo}`}
                >
                  <label className="row" style={{ gap: 6, minWidth: 150 }}>
                    <input
                      type="radio"
                      name={`take-${s.key}`}
                      aria-label={`Posnetek ${t.takeNo} odseka ${s.label}`}
                      checked={t.isCurrent}
                      disabled={pending}
                      onChange={() =>
                        start(async () => {
                          const r = await selectTakeAction(episode.id, t.id);
                          if (!r.ok) setError(r.error ?? "Napaka");
                          router.refresh();
                        })
                      }
                    />
                    Posnetek {t.takeNo} · {fmtTime(t.durationS)}
                  </label>
                  <audio controls preload="none" src={t.url} style={{ height: 32, flex: 1 }} />
                  <QualityChip take={t} measured={measured[t.id]} />
                  {t.isStale ? <span className="chip chip-warn">ni aktualen</span> : null}
                </div>
              ))}
            </section>
          );
        })}

        <div
          className="card card-pad"
          style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}
        >
          <div>
            <label className="lbl" htmlFor="narrator">
              Pripovedovalec
            </label>
            <select
              id="narrator"
              className="sel"
              style={{ width: 200 }}
              value={narrator}
              onChange={(e) => setNarrator(e.target.value)}
            >
              <option value="">izberi …</option>
              {props.narrators.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            {props.narrators.length === 0 ? (
              <div className="hint">
                Dodaj pripovedovalce v <Link href="/admin/nastavitve">Nastavitvah</Link>.
              </div>
            ) : null}
          </div>
          <EpisodeKindSelect id={episode.id} kind={episode.kind} pilotTaken={props.pilot.taken} />
          <button
            type="button"
            className="btn"
            disabled={missing.length > 0 || !!status}
            onClick={doPreview}
          >
            Predogled celote
          </button>
          <button
            type="button"
            className="btnp"
            disabled={missing.length > 0 || !narrator || !!status || pilotConflict}
            onClick={publish}
          >
            Objavi v knjižnico
          </button>
          <div className="hint" style={{ flexBasis: "100%" }}>
            Premori 0,6 s med odseki, 1,2 s pred ritualom in 2 s na koncu · filter 80 Hz ·
            normalizacija na −16 LUFS · MP3 mono 64 kbps.
            {missing.length ? ` Manjka: ${missing.map((m) => m.label).join(", ")}.` : ""}
          </div>
          {pilotConflict ? (
            <div className="err" role="alert" style={{ flexBasis: "100%" }}>
              Ta svet že ima pilotno epizodo. Izberi drugo vrsto epizode, nato objavi.
            </div>
          ) : null}
          {preview ? (
            <div style={{ flexBasis: "100%" }}>
              <audio controls src={preview.url} style={{ width: "100%" }} />
              <div className="hint">
                {fmtTime(preview.seconds)} · {preview.lufs.toFixed(1)} LUFS
              </div>
            </div>
          ) : null}
          {status ? (
            <div className="hint" role="status" style={{ flexBasis: "100%" }}>
              {status}
            </div>
          ) : null}
          {error ? (
            <div className="err" role="alert" style={{ flexBasis: "100%" }}>
              {error}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

function QualityChip({ take, measured }: { take: Take; measured?: TakeMetrics }) {
  const m: TakeMetrics | undefined =
    take.noiseDb != null && take.snrDb != null && take.speechDb != null && take.peakDb != null
      ? { peakDb: take.peakDb, noiseDb: take.noiseDb, speechDb: take.speechDb, snrDb: take.snrDb }
      : measured;
  if (!m) return <span className="chip">merim …</span>;
  const r = rateTake(m);
  const cls =
    r.level === "good" ? "chip chip-ok" : r.level === "ok" ? "chip chip-warn" : "chip chip-err";
  const label = r.level === "good" ? "čist" : r.level === "ok" ? "sprejemljiv" : "slab";
  return (
    <span
      className={cls}
      title={[
        `šum ${m.noiseDb} dB`,
        `govor/šum ${m.snrDb} dB`,
        `vrh ${m.peakDb} dB`,
        ...r.notes,
      ].join("\n")}
      data-testid={`quality-${take.sectionKey}-${take.takeNo}`}
    >
      {label} · šum {m.noiseDb} dB · S/Š {m.snrDb} dB
    </span>
  );
}
