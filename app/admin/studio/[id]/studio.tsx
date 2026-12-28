"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Section, SectionKey } from "@/modules/episodes/types";
import { encodeMp3 } from "@/modules/audio/mp3";
import { normalizeTo } from "@/modules/audio/assemble";
import { highPass } from "@/modules/audio/filters";
import { evenOut } from "@/modules/audio/voice-polish";
import { analyzeTake, rateTake, type TakeRating } from "@/modules/audio/quality";
import { cutPoints, nearest, sentenceStarts } from "@/modules/audio/pauses";
import { peakDb, rmsDb } from "@/modules/audio/loudness";
import {
  RecorderEngine,
  decodeToMono,
  listMicrophones,
  type Level,
} from "@/ui/studio/recorder-engine";
import { StudioSound } from "@/ui/studio/studio-sound";
import { listPending, removePending, savePending } from "@/ui/studio/pending-takes";
import { UploadAlert } from "@/ui/studio/upload-alert";
import { useUploadQueue } from "@/ui/studio/use-upload-queue";
import { useLeaveGuard } from "@/ui/use-leave-guard";
import {
  DEAD_MIC_HINT,
  fmtTime,
  MIC_WAITING_HINT,
  micErrorMessage,
  SILENT_PEAK_DB,
} from "@/ui/use-media-recorder";
import { resetSessionAction } from "./actions";

type TakeInfo = {
  id: string;
  sectionKey: string;
  isCurrent: boolean;
  isStale: boolean;
  url: string;
};
type Phase = "init" | "idle" | "noise" | "countdown" | "recording" | "paused" | "fixing" | "error";

const PHASE_LABEL: Record<Phase, string> = {
  init: "pripravljam mikrofon",
  idle: "pripravljen",
  noise: "šum ozadja",
  countdown: "odštevanje",
  recording: "snemanje",
  paused: "pavza",
  fixing: "popravek",
  error: "napaka",
};

/** Krajši zavržen poskus je spodrsljaj na začetku in ga ne hranimo. */
const KEEP_DISCARDED_S = 5;

/** Koliko posnetka pred rezom slišiš, preden nadaljuješ. */
const LEAD_IN_S = 3;

/** Popravek od stavka: možni rezi in besede na začetku popravka. */
type Fix = { cuts: number[]; at: number; total: number; words: number };

const plural = (n: number) =>
  n === 0
    ? "ni posnetka"
    : `${n} ${n % 100 === 1 ? "posnetek" : n % 100 === 2 ? "posnetka" : n % 100 === 3 || n % 100 === 4 ? "posnetki" : "posnetkov"}`;

export function Studio(props: {
  episode: { id: string; title: string; version: number };
  sections: Section[];
  takes: TakeInfo[];
  wpm: number;
  startKey: SectionKey | null;
}) {
  const { episode, sections } = props;
  const router = useRouter();
  const engine = useRef<RecorderEngine | null>(null);
  const [phase, setPhase] = useState<Phase>("init");
  const [idx, setIdx] = useState(() =>
    Math.max(0, props.startKey ? sections.findIndex((s) => s.key === props.startKey) : 0),
  );
  const [countdown, setCountdown] = useState(0);
  const [level, setLevel] = useState<Level>({ peak: 0, rms: 0 });
  const [clipped, setClipped] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [noiseDb, setNoiseDb] = useState<number | null>(null);
  const [deadMic, setDeadMic] = useState(false);
  const [lastQuality, setLastQuality] = useState<{
    label: string;
    rating: TakeRating;
    text: string;
  } | null>(null);
  const silentSince = useRef<number | null>(null);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [micId, setMicId] = useState<string>("");
  const [fontSize, setFontSize] = useState(32);
  const [wpm, setWpm] = useState(props.wpm);
  const [autoScroll, setAutoScroll] = useState(true);
  const [wordPos, setWordPos] = useState(0);
  /** Dolžina trenutnega posnetka odseka. */
  const [elapsed, setElapsed] = useState(0);
  const [fix, setFix] = useState<Fix | null>(null);
  const [listening, setListening] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [takes, setTakes] = useState<TakeInfo[]>(props.takes);
  const [message, setMessage] = useState<string | null>(null);
  const [micTest, setMicTest] = useState<"idle" | "recording" | "processing" | "playing">("idle");
  /** Napredek priprave zvoka; prvič se prenese model. */
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const sessionTakeIds = useRef<string[]>([]);
  /** Kodiranje in shranjevanje v brskalnik; nalaganje na strežnik teče posebej. */
  const saves = useRef<Set<Promise<void>>>(new Set());
  const sessionStart = useRef(Date.now());
  /** Odseki, posneti v tej seji, tudi če še niso naloženi. */
  const recordedNow = useRef<Set<string>>(new Set());
  const phaseRef = useRef<Phase>("init");
  const idxRef = useRef(idx);
  const wordPosRef = useRef(0);
  const quietSince = useRef<number | null>(null);
  const noiseMeasured = useRef(false);

  phaseRef.current = phase;
  idxRef.current = idx;
  wordPosRef.current = wordPos;

  const words = useMemo(() => sections.map((s) => s.text.split(/\s+/).filter(Boolean)), [sections]);
  const takeCount = (key: string) => takes.filter((t) => t.sectionKey === key).length;
  const hasCurrent = (key: string) =>
    takes.some((t) => t.sectionKey === key && t.isCurrent && !t.isStale);
  const isRecorded = useRef<(key: string) => boolean>(() => false);
  isRecorded.current = (key) => recordedNow.current.has(key) || hasCurrent(key);

  useLeaveGuard(
    phase === "recording" || phase === "paused" || fix !== null,
    "Snemanje teče. Če odideš, trenutni odsek ne bo shranjen. Želiš oditi?",
  );

  /* ---------- mikrofon ---------- */
  const initMic = useCallback(async (deviceId?: string) => {
    setPhase("init");
    const hint = window.setTimeout(() => setMessage(MIC_WAITING_HINT), 1500);
    try {
      const e = engine.current ?? new RecorderEngine();
      engine.current = e;
      e.onLevel = (l) => {
        setLevel(l);
        if (l.peak >= 0.99) setClipped(true);
        // Digitalna tišina več kot 2 s = mikrofon je utišan na ravni sistema.
        const peakDbNow = l.peak > 0 ? 20 * Math.log10(l.peak) : -300;
        if (peakDbNow < SILENT_PEAK_DB) {
          silentSince.current ??= performance.now();
          if (performance.now() - silentSince.current > 2000) setDeadMic(true);
        } else {
          silentSince.current = null;
          setDeadMic(false);
        }
        const rec = phaseRef.current === "recording";
        const db = l.rms > 0 ? 20 * Math.log10(l.rms) : -100;
        if (rec && db < -45) {
          quietSince.current ??= performance.now();
          if (performance.now() - quietSince.current > 3000) setQuiet(true);
        } else {
          quietSince.current = null;
          if (db >= -45) setQuiet(false);
        }
      };
      e.onMuteChange = (m) => setDeadMic(m);
      await e.init(deviceId);
      setDeadMic(e.trackMuted);
      window.clearTimeout(hint);
      setMessage(null);
      setMics(await listMicrophones());
      setPhase("idle");
    } catch (err) {
      window.clearTimeout(hint);
      setPhase("error");
      setMessage(micErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    void initMic();
    return () => {
      void engine.current?.close();
    };
  }, [initMic]);

  /* ---------- nalaganje (IndexedDB → strežnik) ---------- */
  const {
    uploading,
    error: uploadError,
    flush,
  } = useUploadQueue(episode.id, (t, takeId) => {
    if (!t.extra) sessionTakeIds.current.push(takeId);
    setTakes((ts) => [
      ...ts.map((x) =>
        !t.extra && x.sectionKey === t.sectionKey ? { ...x, isCurrent: false } : x,
      ),
      {
        id: takeId,
        sectionKey: t.sectionKey,
        isCurrent: !t.extra,
        isStale: t.version != null && t.version !== episode.version,
        url: URL.createObjectURL(t.blob),
      },
    ]);
  });

  const finishTake = useCallback(
    (sectionKey: string, extra = false) => {
      const e = engine.current!;
      const samples = e.stop();
      if (samples.length < e.sampleRate * 0.3) return;
      if (peakDb(samples) < SILENT_PEAK_DB) {
        setDeadMic(true);
        setMessage("Posnetek je bil tišina, zato ni shranjen.");
        return;
      }
      const sr = e.sampleRate;
      const metrics = analyzeTake(samples, sr);
      if (!extra) {
        recordedNow.current.add(sectionKey);
        const label = sections.find((x) => x.key === sectionKey)?.label ?? sectionKey;
        setLastQuality({
          label,
          rating: rateTake(metrics),
          text: `šum ${metrics.noiseDb} dB · govor/šum ${metrics.snrDb} dB · vrh ${metrics.peakDb} dB`,
        });
      }
      const createdAt = Date.now();
      const job = (async () => {
        const mp3 = encodeMp3(samples, sr, 128);
        await savePending({
          episodeId: episode.id,
          sectionKey,
          durationS: samples.length / sr,
          peakDb: metrics.peakDb,
          noiseDb: metrics.noiseDb,
          speechDb: metrics.speechDb,
          snrDb: metrics.snrDb,
          blob: new Blob([mp3 as BlobPart], { type: "audio/mpeg" }),
          version: episode.version,
          extra,
          createdAt,
        });
        void flush();
      })().catch(() => {
        recordedNow.current.delete(sectionKey);
        setMessage(
          "Posnetka ni bilo mogoče shraniti v brskalnik. Sprosti prostor in ponovi odsek.",
        );
      });
      saves.current.add(job);
      void job.finally(() => saves.current.delete(job));
    },
    [episode.id, episode.version, flush, sections],
  );

  /* ---------- snemanje ---------- */
  const countDown = useCallback(async () => {
    setPhase("countdown");
    for (let n = 3; n >= 1; n--) {
      setCountdown(n);
      await new Promise((r) => setTimeout(r, 1000));
    }
    setCountdown(0);
  }, []);

  const beginRecording = useCallback(async () => {
    const e = engine.current;
    if (!e?.ready) return;
    player.current?.pause();
    setListening(null);
    setMessage(null);
    if (e.trackMuted) {
      setDeadMic(true);
      return;
    }
    if (!noiseMeasured.current) {
      setPhase("noise");
      const silence = await e.measure(2);
      if (peakDb(silence) < SILENT_PEAK_DB) {
        setDeadMic(true);
        setPhase("idle");
        return;
      }
      setNoiseDb(Math.round(rmsDb(silence)));
      noiseMeasured.current = true;
    }
    await countDown();
    setWordPos(0);
    setElapsed(0);
    setClipped(false);
    e.start();
    setPhase("recording");
  }, [countDown]);

  const next = useCallback(() => {
    const p = phaseRef.current;
    const i = idxRef.current;
    if (p === "recording" || p === "paused") {
      finishTake(sections[i].key);
      const following = sections[i + 1];
      if (following && !isRecorded.current(following.key)) {
        setIdx(i + 1);
        setWordPos(0);
        setElapsed(0);
        engine.current!.start();
        setPhase("recording");
      } else {
        // Naslednji odsek že ima dober posnetek (ponovitev enega odseka): ne snemamo čezenj.
        setPhase("idle");
        setMessage(
          following
            ? `Odsek »${sections[i].label}« je posnet. Naslednji že ima posnetek, zato se je snemanje ustavilo. Poslušaj ga s tipko L ali pojdi na objavo.`
            : "Zadnji odsek je posnet. Pojdi na »Poslušanje in objava«.",
        );
      }
    } else if (p === "idle" && i < sections.length - 1) {
      setIdx(i + 1);
      setWordPos(0);
      setElapsed(0);
    }
  }, [finishTake, sections]);

  const retake = useCallback(() => {
    const p = phaseRef.current;
    if (p === "recording" || p === "paused") {
      const e = engine.current!;
      // Daljši poskus obdržimo kot dodaten posnetek, da napačen pritisk ne izbriše dela.
      if (e.capturedSeconds >= KEEP_DISCARDED_S) {
        finishTake(sections[idxRef.current].key, true);
      } else e.discard();
    }
    if (["recording", "paused", "idle"].includes(p)) void beginRecording();
  }, [beginRecording, finishTake, sections]);

  const togglePause = useCallback(() => {
    const p = phaseRef.current;
    if (p === "recording") {
      engine.current!.pause();
      setPhase("paused");
    } else if (p === "paused") {
      engine.current!.resume();
      setPhase("recording");
    }
  }, []);

  /* ---------- popravek od stavka ---------- */
  const playLeadIn = useCallback((cut: number) => {
    const e = engine.current!;
    const all = e.captured();
    void e.play(
      all.slice(
        Math.round(Math.max(0, cut - LEAD_IN_S) * e.sampleRate),
        Math.round(cut * e.sampleRate),
      ),
    );
  }, []);

  const moveCut = useCallback(
    (f: Fix, at: number, word?: number) => {
      const cut = f.cuts[at];
      const starts = sentenceStarts(words[idxRef.current]);
      setFix({ ...f, at });
      setWordPos(word ?? (starts.length ? nearest(starts, (f.words * cut) / f.total) : 0));
      playLeadIn(cut);
    },
    [playLeadIn, words],
  );

  /** Brez besede: zadnji premor pred napako. Z besedo: premor najbližje začetku njene povedi. */
  const startFix = useCallback(
    (word?: number) => {
      const p = phaseRef.current;
      const e = engine.current;
      if (!e || !["recording", "paused", "fixing"].includes(p)) return;
      e.pause();
      setPhase("fixing");
      const all = e.captured();
      const f: Fix = fix ?? {
        cuts: cutPoints(all, e.sampleRate),
        at: 0,
        total: Math.max(0.1, all.length / e.sampleRate),
        words: wordPosRef.current,
      };
      if (word === undefined) {
        moveCut(f, fix ? Math.max(0, fix.at - 1) : f.cuts.length - 1);
        return;
      }
      const start = sentenceStarts(words[idxRef.current])
        .filter((s) => s <= word)
        .pop()!;
      const time = f.words > 0 ? (f.total * start) / f.words : 0;
      moveCut(f, f.cuts.indexOf(nearest(f.cuts, time)), start);
    },
    [fix, moveCut, words],
  );

  const cancelFix = useCallback(() => {
    if (!fix) return;
    engine.current!.stopPlayback();
    setWordPos(fix.words);
    setFix(null);
    setPhase("paused");
  }, [fix]);

  const continueFix = useCallback(async () => {
    if (!fix || phaseRef.current !== "fixing") return;
    const e = engine.current!;
    e.stopPlayback();
    const cut = fix.cuts[fix.at];
    await countDown();
    e.keep(cut);
    setElapsed(cut);
    setFix(null);
    e.resume();
    setPhase("recording");
  }, [countDown, fix]);

  /* ---------- poslušanje v studiu ---------- */
  const listen = useCallback(
    (key: string) => {
      const a = player.current;
      const take = takes.find((t) => t.sectionKey === key && t.isCurrent && !t.isStale);
      if (!a || !take || phaseRef.current !== "idle" || micTest !== "idle") return;
      if (listening === key) {
        a.pause();
        setListening(null);
        return;
      }
      a.src = take.url;
      setListening(key);
      a.play().catch(() => {
        setListening(null);
        setMessage("Posnetka ni bilo mogoče predvajati. Osveži stran in poskusi znova.");
      });
    },
    [listening, micTest, takes],
  );

  const toStart = useCallback(async () => {
    if (!window.confirm("Zavržem posnetke te seje in začnem pri 1. odseku?")) return;
    engine.current?.discard();
    setPhase("idle");
    await Promise.all([...saves.current]);
    if (!(await flush())) {
      // Kar še ni naloženo, zavržemo v brskalniku, sicer bi se pozneje naložilo kot izbrano.
      for (const [key, t] of await listPending(episode.id)) {
        if (t.createdAt >= sessionStart.current) await removePending(key);
      }
    }
    recordedNow.current.clear();
    const ids = [...sessionTakeIds.current];
    if (ids.length) {
      const r = await resetSessionAction(episode.id, ids);
      if (!r.ok) setMessage(r.error ?? "Napaka");
      setTakes((ts) => ts.map((t) => (ids.includes(t.id) ? { ...t, isCurrent: false } : t)));
      sessionTakeIds.current = [];
    }
    setIdx(0);
    setWordPos(0);
    setElapsed(0);
  }, [episode.id, flush]);

  const stop = useCallback(async () => {
    const p = phaseRef.current;
    if (p === "recording" || p === "paused") finishTake(sections[idxRef.current].key);
    setPhase("idle");
    setMessage("Shranjujem posnetke …");
    await Promise.all([...saves.current]);
    const ok = await flush();
    setMessage(null);
    // Ob napaki ostanemo tu: opozorilo pove, da je posnetek varen, in ponudi nov poskus.
    if (ok) router.push(`/admin/studio/${episode.id}/objava`);
  }, [episode.id, finishTake, flush, router, sections]);

  /* ---------- bližnjice ---------- */
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      // Med šumom ozadja in odštevanjem so gumbi zaklenjeni; enako velja za tipke.
      const locked = phaseRef.current === "noise" || phaseRef.current === "countdown";
      if (phaseRef.current === "fixing") {
        const inFix: Record<string, () => void> = {
          p: () => startFix(),
          P: () => startFix(),
          r: () => void continueFix(),
          R: () => void continueFix(),
          " ": () => void continueFix(),
          Escape: cancelFix,
        };
        if (inFix[ev.key]) {
          ev.preventDefault();
          inFix[ev.key]();
        }
        return;
      }
      const map: Record<string, () => void> = {
        r: () => phaseRef.current === "idle" && void beginRecording(),
        R: () => phaseRef.current === "idle" && void beginRecording(),
        p: () => startFix(),
        P: () => startFix(),
        l: () => listen(sections[idxRef.current].key),
        L: () => listen(sections[idxRef.current].key),
        " ": togglePause,
        ArrowRight: next,
        Backspace: retake,
        Home: () => !locked && void toStart(),
        Escape: () => !locked && void stop(),
      };
      const fn = map[ev.key];
      if (fn) {
        ev.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    beginRecording,
    cancelFix,
    continueFix,
    listen,
    next,
    retake,
    sections,
    startFix,
    stop,
    toStart,
    togglePause,
  ]);

  /* ---------- teleprompter in čas ---------- */
  useEffect(() => {
    if (phase !== "recording") return;
    const t = window.setInterval(() => {
      setElapsed((e) => e + 0.1);
      if (autoScroll) setWordPos((w) => Math.min(words[idxRef.current].length, w + wpm / 600));
    }, 100);
    return () => window.clearInterval(t);
  }, [phase, autoScroll, wpm, words]);

  const currentWordRef = useRef<HTMLSpanElement>(null);
  const currentSecRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    (currentWordRef.current ?? currentSecRef.current)?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  }, [idx, Math.floor(wordPos / 6)]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- preizkus mikrofona ---------- */
  const testMic = async () => {
    const e = engine.current;
    if (!e?.ready || phase !== "idle") return;
    player.current?.pause();
    setListening(null);
    setMicTest("recording");
    const raw = await e.measure(10);
    const m = analyzeTake(raw, e.sampleRate);
    setLastQuality({
      label: "Preizkus mikrofona",
      rating: rateTake(m),
      text: `šum ${m.noiseDb} dB · govor/šum ${m.snrDb} dB · vrh ${m.peakDb} dB`,
    });
    setTestStatus(null);
    setMicTest("processing");
    const sound = new StudioSound(setTestStatus);
    try {
      // Ista pot kot pri objavi: MP3 posnetka, studijski zvok, glasnost.
      const take = encodeMp3(raw, e.sampleRate, 128).slice().buffer;
      const cleaned = await sound.clean("test", await decodeToMono(take, 48000), false);
      setMicTest("playing");
      await e.play(normalizeTo(evenOut(cleaned, 48000), 48000, -16), 48000);
    } catch {
      setMessage("Studijski zvok ni na voljo, zato slišiš neobdelan posnetek.");
      setMicTest("playing");
      await e.play(normalizeTo(highPass(raw, e.sampleRate, 80), e.sampleRate, -16));
    } finally {
      sound.close();
    }
    setMicTest("idle");
  };

  const busy = phase === "noise" || phase === "countdown";
  const sectionSeconds = (words[idx].length / wpm) * 60;
  const live = phase === "recording" || phase === "paused";
  const levelPct = Math.min(
    100,
    Math.max(0, ((20 * Math.log10(level.peak || 1e-5) + 60) / 60) * 100),
  );

  return (
    <div className="studio">
      <div className="studio-top">
        <Link href={`/admin/pravljice/${episode.id}`}>← Nazaj</Link>
        <strong style={{ fontSize: 16 }}>{episode.title}</strong>
        <span
          className="chip"
          data-testid="rec-state"
          style={{ background: phase === "recording" ? "#c0392b" : "#2c2953", color: "#fff" }}
        >
          {PHASE_LABEL[phase]}
        </span>
        <span>
          Odsek {idx + 1} / {sections.length}
        </span>
        <span title="Čas odseka proti predvidenemu">
          {fmtTime(elapsed)} / {fmtTime(sectionSeconds)}
        </span>
        <label style={{ display: "flex", gap: 6, alignItems: "center", marginLeft: "auto" }}>
          Mikrofon
          <select
            aria-label="Mikrofon"
            value={micId}
            disabled={phase !== "idle"}
            onChange={(e) => {
              setMicId(e.target.value);
              void initMic(e.target.value || undefined);
            }}
            style={{
              background: "#221f45",
              color: "#f2efe6",
              border: "1px solid #3b3870",
              borderRadius: 6,
              height: 30,
            }}
          >
            <option value="">privzeti</option>
            {mics.map((m) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label || "mikrofon"}
              </option>
            ))}
          </select>
        </label>
        <div className="meter" aria-label="Merilnik glasnosti">
          <div style={{ width: `${levelPct}%` }} />
        </div>
        <button
          type="button"
          className="sbtn"
          onClick={testMic}
          disabled={phase !== "idle" || micTest !== "idle"}
        >
          {micTest === "recording"
            ? "Snemam 10 s …"
            : micTest === "processing"
              ? (testStatus ?? "Obdelujem …")
              : micTest === "playing"
                ? "Predvajam …"
                : "Preizkus mikrofona"}
        </button>
      </div>
      <UploadAlert error={uploadError} uploading={uploading} onRetry={() => void flush()} />
      {deadMic ? (
        <div
          role="alert"
          style={{ padding: "10px 20px", background: "#7a1f1a", color: "#fff", fontSize: 14 }}
        >
          {DEAD_MIC_HINT}
        </div>
      ) : null}
      {lastQuality ? (
        <div
          role="status"
          data-testid="take-quality"
          style={{
            padding: "8px 20px",
            fontSize: 13,
            background:
              lastQuality.rating.level === "good"
                ? "#173d2a"
                : lastQuality.rating.level === "ok"
                  ? "#4a3a12"
                  : "#5a1d18",
          }}
        >
          <strong>
            {lastQuality.label}:{" "}
            {lastQuality.rating.level === "good"
              ? "čist posnetek ✓"
              : lastQuality.rating.level === "ok"
                ? "sprejemljivo"
                : "slaba kakovost"}
          </strong>{" "}
          · {lastQuality.text}
          {lastQuality.rating.notes.length ? <> · {lastQuality.rating.notes.join(" ")}</> : null}
        </div>
      ) : null}
      {clipped || quiet || noiseDb != null || message || uploading ? (
        <div
          style={{ padding: "6px 20px", fontSize: 13, display: "flex", gap: 16, flexWrap: "wrap" }}
        >
          {noiseDb != null ? (
            <span>
              Šum ozadja: {noiseDb} dBFS{" "}
              {noiseDb > -50 ? "· glasno ozadje, poišči tišji prostor" : "· v redu"}
            </span>
          ) : null}
          {clipped ? (
            <span style={{ color: "#ff8a80" }}>Signal je prerezan: odmakni se od mikrofona.</span>
          ) : null}
          {quiet ? (
            <span style={{ color: "#f6c96b" }}>Pretiho: približaj se mikrofonu.</span>
          ) : null}
          {message ? <span>{message}</span> : null}
          {uploading ? <span>Nalagam posnetek …</span> : null}
        </div>
      ) : phase === "noise" ? null : null}
      {phase === "noise" ? (
        <div style={{ padding: "6px 20px", fontSize: 13 }}>Šum ozadja: bodi tiho 2 sekundi …</div>
      ) : null}

      <div className="studio-body">
        <div className="prompter" style={{ fontSize }}>
          {sections.map((s, i) => (
            <div
              key={s.key}
              ref={i === idx ? currentSecRef : undefined}
              className={`sec ${i === idx ? "current" : i < idx ? "done" : ""}`}
            >
              <div className="sec-label">
                {i + 1}. {s.label}
              </div>
              {i === idx
                ? words[i].map((w, j) => (
                    <span
                      key={j}
                      ref={j === Math.floor(wordPos) ? currentWordRef : undefined}
                      className={j < Math.floor(wordPos) ? "w-read" : undefined}
                      data-tap={live || phase === "fixing" ? "" : undefined}
                      onClick={live || phase === "fixing" ? () => startFix(j) : undefined}
                    >
                      {w}{" "}
                    </span>
                  ))
                : s.text}
            </div>
          ))}
        </div>
        <aside className="studio-side">
          <div
            style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: "#b9b2f0" }}
          >
            Odseki
          </div>
          {sections.map((s, i) => (
            <div key={s.key} style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={`sec-item ${i === idx ? "current" : ""}`}
                disabled={!["idle", "init", "error"].includes(phase)}
                style={{ flex: 1 }}
                onClick={() => {
                  setIdx(i);
                  setWordPos(0);
                  setElapsed(0);
                }}
              >
                <div>
                  {i + 1}. {s.label}
                </div>
                <div
                  data-testid={`sec-status-${s.key}`}
                  style={{ fontSize: 12, color: hasCurrent(s.key) ? "#7fd8a4" : "#8d89b8" }}
                >
                  {plural(takeCount(s.key))}
                  {takes.some((t) => t.sectionKey === s.key && t.isCurrent && t.isStale)
                    ? " · ni aktualen"
                    : ""}
                </div>
              </button>
              {hasCurrent(s.key) ? (
                <button
                  type="button"
                  className="sbtn"
                  style={{ height: "auto" }}
                  aria-label={`${listening === s.key ? "Ustavi" : "Poslušaj"} ${s.label}`}
                  disabled={phase !== "idle"}
                  onClick={() => listen(s.key)}
                >
                  {listening === s.key ? "■" : "▶"}
                </button>
              ) : null}
            </div>
          ))}
          <label style={{ fontSize: 13, marginTop: 12 }}>
            Velikost besedila: {fontSize} px
            <input
              type="range"
              min={28}
              max={36}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              style={{ width: "100%" }}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Hitrost: {wpm} besed/min
            <input
              type="range"
              min={80}
              max={150}
              value={wpm}
              onChange={(e) => setWpm(Number(e.target.value))}
              style={{ width: "100%" }}
            />
          </label>
          <label style={{ fontSize: 13, display: "flex", gap: 6 }}>
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
            />
            Samodejni pomik
          </label>
        </aside>
      </div>

      <div className="studio-btns">
        {phase === "fixing" && fix ? (
          <>
            <button type="button" className="sbtn rec" onClick={() => void continueFix()}>
              ● Nadaljuj od tu <kbd>preslednica</kbd>
            </button>
            <button
              type="button"
              className="sbtn"
              onClick={() => startFix()}
              disabled={fix.at === 0}
            >
              Še malo nazaj <kbd>P</kbd>
            </button>
            <button type="button" className="sbtn" onClick={() => playLeadIn(fix.cuts[fix.at])}>
              Poslušaj še enkrat
            </button>
            <button type="button" className="sbtn" onClick={cancelFix}>
              Prekliči popravek <kbd>Esc</kbd>
            </button>
          </>
        ) : live ? (
          <>
            <button type="button" className="sbtn" onClick={togglePause}>
              {phase === "paused" ? "Nadaljuj" : "Pavza"} <kbd>preslednica</kbd>
            </button>
            <button type="button" className="sbtn" onClick={() => startFix()}>
              Popravi <kbd>P</kbd>
            </button>
            <button type="button" className="sbtn" onClick={next}>
              {idx < sections.length - 1 ? "Naslednji odsek" : "Zaključi odsek"} <kbd>→</kbd>
            </button>
            <button type="button" className="sbtn" onClick={retake}>
              Ponovi cel odsek <kbd>⌫</kbd>
            </button>
            <button type="button" className="sbtn" onClick={() => void stop()}>
              ■ Končaj <kbd>Esc</kbd>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="sbtn rec"
              onClick={() => void beginRecording()}
              disabled={phase !== "idle"}
            >
              ● {hasCurrent(sections[idx].key) ? "Snemaj znova" : "Snemaj"} <kbd>R</kbd>
            </button>
            {hasCurrent(sections[idx].key) ? (
              <button
                type="button"
                className="sbtn"
                onClick={() => listen(sections[idx].key)}
                disabled={phase !== "idle"}
              >
                {listening === sections[idx].key ? "■ Ustavi" : "▶ Poslušaj odsek"} <kbd>L</kbd>
              </button>
            ) : null}
            <button
              type="button"
              className="sbtn"
              onClick={next}
              disabled={busy || idx >= sections.length - 1}
            >
              Naslednji odsek <kbd>→</kbd>
            </button>
            <button type="button" className="sbtn" onClick={() => void toStart()} disabled={busy}>
              Na začetek <kbd>Home</kbd>
            </button>
            <button type="button" className="sbtn" onClick={() => void stop()} disabled={busy}>
              Poslušanje in objava <kbd>Esc</kbd>
            </button>
          </>
        )}
        <span style={{ marginLeft: "auto", fontSize: 13, color: "#b9b2f0" }}>
          {phase === "fixing"
            ? "Slišiš zadnje 3 sekunde pred rezom. Nadaljuj z naslednjim stavkom."
            : live
              ? "Zmota? Pritisni P ali tapni stavek, od katerega želiš ponoviti."
              : "Vsak odsek se shrani takoj."}
        </span>
      </div>
      <audio ref={player} hidden onEnded={() => setListening(null)} />
      {countdown ? <div className="countdown">{countdown}</div> : null}
    </div>
  );
}
