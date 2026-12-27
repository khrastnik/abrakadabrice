"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { EpisodeKind, RecordingTake } from "@/modules/episodes/types";
import { assembleEpisode, normalizeTo, TARGET_LUFS } from "@/modules/audio/assemble";
import { integratedLoudness } from "@/modules/audio/loudness";
import { highPass } from "@/modules/audio/filters";
import { analyzeTake, rateTake, type TakeMetrics } from "@/modules/audio/quality";
import { encodeMp3 } from "@/modules/audio/mp3";
import { balanceTone, evenOut } from "@/modules/audio/voice-polish";
import { decodeToMono } from "@/ui/studio/recorder-engine";
import { StudioSound } from "@/ui/studio/studio-sound";
import { fmtTime } from "@/ui/use-media-recorder";
import { UploadAlert } from "@/ui/studio/upload-alert";
import { useUploadQueue } from "@/ui/studio/use-upload-queue";
import { selectTakeAction } from "../actions";
import { EpisodeKindSelect } from "../episode-kind";

type Take = RecordingTake & { url: string };
const SR = 48000;
type Built = { blob: Blob; seconds: number; lufs: number };
type Preview = { url: string; seconds: number; lufs: number };

export function PublishView(props: {
  episode: { id: string; title: string; kind: EpisodeKind };
  pilot: { published: boolean; taken: boolean };
  worldName: string;
  sections: { key: string; label: string }[];
  takes: Take[];
  narrators: string[];
  /** Epizoda je že v knjižnici: posnetki so zaklenjeni, zamenja se lahko samo zvok. */
  published: boolean;
  narrator: string | null;
}) {
  const { episode, sections, takes } = props;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [narrator, setNarrator] = useState(
    props.narrator ?? (props.narrators.length === 1 ? props.narrators[0] : ""),
  );
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [studioSound, setStudioSound] = useState(true);
  const [preview, setPreview] = useState<{ final: Preview; original: Preview | null } | null>(null);
  const sound = useRef<StudioSound | null>(null);
  useEffect(() => () => sound.current?.close(), []);

  const clearPreview = () => {
    if (preview) {
      URL.revokeObjectURL(preview.final.url);
      if (preview.original) URL.revokeObjectURL(preview.original.url);
    }
    setPreview(null);
  };

  // Posnetki, ki se v studiu niso naložili, se naložijo tudi od tu.
  const queue = useUploadQueue(episode.id, () => router.refresh());
  const pilotConflict = !props.published && episode.kind === "pilot" && props.pilot.published;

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

  const loadParts = async () => {
    setStatus("Nalagam posnetke …");
    return Promise.all(
      sections.map(async (s) => {
        const t = current(s.key)!;
        const res = await fetch(t.url);
        if (!res.ok) throw new Error("Posnetka ni bilo mogoče naložiti. Osveži stran.");
        return { id: t.id, key: s.key, samples: await decodeToMono(await res.arrayBuffer(), SR) };
      }),
    );
  };

  /** Odstrani odmev in šum vsakega odseka, nato uravna barvo in glasnost celote. */
  const master = async (parts: { id: string; key: string; samples: Float32Array }[]) => {
    const cleaner = (sound.current ??= new StudioSound());
    let done = 0;
    const progress = () => setStatus(`Pripravljam studijski zvok … ${done} / ${parts.length}`);
    progress();
    const cleaned = await Promise.all(
      parts.map(async (p) => {
        const samples = await cleaner.clean(p.id, p.samples);
        done++;
        progress();
        return { key: p.key, samples };
      }),
    );
    return evenOut(balanceTone(assembleEpisode(cleaned, SR), SR), SR);
  };

  /** Brez studijskega zvoka: samo filter 80 Hz proti ropotu (ventilator, miza). */
  const plain = (parts: { key: string; samples: Float32Array }[]) =>
    assembleEpisode(
      parts.map((p) => ({ key: p.key, samples: highPass(p.samples, SR, 80) })),
      SR,
    );

  /** Normalizira na −16 LUFS in kodira MP3 mono 64 kbps. */
  const encode = async (assembled: Float32Array): Promise<Built> => {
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
    clearPreview();
    const show = (b: Built): Preview => ({
      url: URL.createObjectURL(b.blob),
      seconds: b.seconds,
      lufs: b.lufs,
    });
    try {
      const parts = await loadParts();
      const original = await encode(plain(parts));
      const final = studioSound ? await encode(await master(parts)) : original;
      setPreview({ final: show(final), original: studioSound ? show(original) : null });
    } catch (e) {
      setStatus(null);
      setError((e as Error).message);
    }
  };

  const publish = async () => {
    if (
      props.published &&
      !window.confirm("Zamenjam zvok objavljene pravljice? Starši bodo od zdaj slišali novega.")
    )
      return;
    setError(null);
    try {
      const parts = await loadParts();
      const r = await encode(studioSound ? await master(parts) : plain(parts));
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
            {props.published ? null : (
              <Link className="btn" href={`/admin/studio/${episode.id}`}>
                Nazaj v studio
              </Link>
            )}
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
                {props.published ? null : (
                  <Link
                    className="btn"
                    style={{ height: 28 }}
                    href={`/admin/studio/${episode.id}?odsek=${s.key}`}
                    aria-label={`Ponovi odsek ${s.label}`}
                  >
                    Ponovi odsek
                  </Link>
                )}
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
                      disabled={pending || !!status || props.published}
                      onChange={() =>
                        start(async () => {
                          clearPreview();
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
          {props.published ? null : (
            <EpisodeKindSelect id={episode.id} kind={episode.kind} pilotTaken={props.pilot.taken} />
          )}
          <label className="row" style={{ gap: 6, height: 36 }}>
            <input
              type="checkbox"
              checked={studioSound}
              disabled={!!status}
              onChange={(e) => {
                setStudioSound(e.target.checked);
                clearPreview();
              }}
            />
            Studijski zvok
          </label>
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
            {props.published ? "Zamenjaj zvok v knjižnici" : "Objavi v knjižnico"}
          </button>
          <div className="hint" style={{ flexBasis: "100%" }}>
            {studioSound
              ? "Studijski zvok odstrani šum in odmev prostora ter uravna glas. Obdelava teče v tem brskalniku, izvirni posnetki ostanejo shranjeni."
              : "Brez studijskega zvoka: samo filter proti ropotu in izenačena glasnost."}
            {missing.length ? ` Manjka: ${missing.map((m) => m.label).join(", ")}.` : ""}
          </div>
          {pilotConflict ? (
            <div className="err" role="alert" style={{ flexBasis: "100%" }}>
              Ta svet že ima pilotno epizodo. Izberi drugo vrsto epizode, nato objavi.
            </div>
          ) : null}
          {preview ? (
            <div style={{ flexBasis: "100%" }}>
              {preview.original ? (
                <PreviewPlayer label="Prej (izvirni posnetek)" preview={preview.original} />
              ) : null}
              <PreviewPlayer
                label={preview.original ? "Potem (studijski zvok)" : "Predogled"}
                preview={preview.final}
              />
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

function PreviewPlayer({ label, preview }: { label: string; preview: Preview }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div className="lbl">{label}</div>
      <audio controls src={preview.url} aria-label={label} style={{ width: "100%" }} />
      <div className="hint">
        {fmtTime(preview.seconds)} · {preview.lufs.toFixed(1)} LUFS
      </div>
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
