"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FULLSCREEN_EVENTS,
  canFullscreen,
  enterFullscreen,
  exitFullscreen,
  isFullscreen,
} from "./fullscreen";

const REASONS = ["Prestrašljivo", "Predolgo", "Dolgočasno", "Zvok", "Glas", "Drugo"];
const fmt = (s: number) =>
  Number.isFinite(s)
    ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
    : "0:00";

type Props = {
  token: string;
  /** Izbrana prejšnja pravljica; null = tista iz povezave. */
  storyId: string | null;
  title: string;
  subtitle: string;
  worldName: string;
  name: string | null;
  recent: { storyId: string; title: string; worldName: string }[];
};

/** Nočni predvajalnik (PRD: Predvajalnik): en gumb, ±15 s, zatemnitev, ocena po koncu. */
export function Player({ token, storyId, title, subtitle, worldName, name, recent }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [dim, setDim] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState(0);
  const [rating, setRating] = useState<1 | -1 | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  /** Starš je cel zaslon zaprl; ob naslednjem predvajanju ga ne vsiljujemo. */
  const fullDeclined = useRef(false);
  const sentMarks = useRef(new Set<string>());
  const query = storyId ? `?s=${encodeURIComponent(storyId)}` : "";
  const key = `abk-pos-${token}${storyId ? `-${storyId}` : ""}`;

  const event = useCallback(
    (e: string, position?: number) => {
      if (sentMarks.current.has(e) && e !== "play") return;
      sentMarks.current.add(e);
      void fetch(`/api/player/${token}/event${query}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event: e, position }),
        keepalive: true,
      }).catch(() => {});
    },
    [token, query],
  );

  useEffect(() => {
    event("open");
    try {
      const saved = Number(localStorage.getItem(key));
      if (saved > 5) setResumeAt(saved);
    } catch {
      /* zasebno okno */
    }
  }, [event, key]);

  // Media Session: naslov in svet na zaklenjenem zaslonu
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: worldName,
      album: "Abrakadabrica",
    });
    navigator.mediaSession.setActionHandler("play", () => void audio.current?.play());
    navigator.mediaSession.setActionHandler("pause", () => audio.current?.pause());
    navigator.mediaSession.setActionHandler("seekbackward", () => skip(-15));
    navigator.mediaSession.setActionHandler("seekforward", () => skip(15));
  }, [title, worldName]);

  // Zatemnitev po 10 s predvajanja
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => setDim(true), 10_000);
    return () => window.clearTimeout(t);
  }, [playing]);

  // Izhod s potezo ali tipko sistema mora vrniti običajno razporeditev
  useEffect(() => {
    const onChange = () => {
      const on = isFullscreen(document);
      setFull(on);
      if (!on) fullDeclined.current = true;
    };
    for (const e of FULLSCREEN_EVENTS) document.addEventListener(e, onChange);
    return () => {
      for (const e of FULLSCREEN_EVENTS) document.removeEventListener(e, onChange);
    };
  }, []);

  /**
   * Ob prvem dotiku kjerkoli na strani (brez dotika ga brskalnik ne dovoli), samo na napravah
   * na dotik in kjer brskalnik to zmore. Gumb za cel zaslon in povezave imajo svoje dejanje.
   */
  const autoFull = (e: React.MouseEvent) => {
    if (fullDeclined.current || full || !canFullscreen(document)) return;
    if ((e.target as Element).closest("a, [data-full-toggle]")) return;
    if (window.matchMedia("(pointer: coarse)").matches) void enterFullscreen(document);
  };

  const toggleFull = () => {
    if (full) {
      fullDeclined.current = true;
      setFull(false);
      void exitFullscreen(document);
    } else {
      // Brez podpore (iPhone) ostane razporeditev čez ves vidni del strani.
      setFull(true);
      window.scrollTo(0, 0);
      void enterFullscreen(document);
    }
  };

  const skip = (d: number) => {
    const a = audio.current;
    if (a) a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + d));
  };

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      if (resumeAt && a.currentTime < 1) a.currentTime = resumeAt;
      setResumeAt(null);
      try {
        await a.play();
        event("play", a.currentTime);
      } catch {
        setError((n) => n + 1);
      }
    } else a.pause();
  };

  const onTime = () => {
    const a = audio.current!;
    setPos(a.currentTime);
    const pct = a.duration ? a.currentTime / a.duration : 0;
    for (const p of [25, 50, 75]) if (pct * 100 >= p) event(`progress_${p}`, a.currentTime);
    if (Math.floor(a.currentTime) % 5 === 0) {
      try {
        localStorage.setItem(key, String(Math.floor(a.currentTime)));
      } catch {
        /* zasebno okno */
      }
    }
  };

  const sendFeedback = async (r: 1 | -1, rs: string[] = [], t = "") => {
    await fetch(`/api/player/${token}/feedback${query}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating: r, reasons: rs, text: t || undefined }),
    });
    setSent(true);
  };

  return (
    <div className={full ? "player player-full" : "player"} onClick={autoFull}>
      <div className="player-brand">
        <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#8f88c8" />
        </svg>
        Abrakadabrica
      </div>
      <div className="player-cover" aria-hidden="true">
        <svg width="120" height="120" viewBox="0 0 32 32">
          <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F6C96B" />
        </svg>
      </div>
      <h1 className="player-title">{title}</h1>
      <p className="player-sub">{subtitle}</p>

      <audio
        ref={audio}
        src={`/api/player/${token}/audio${query}`}
        preload="metadata"
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onTimeUpdate={onTime}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setDim(false);
          setEnded(true);
          event("complete", dur);
          try {
            localStorage.removeItem(key);
          } catch {
            /* zasebno okno */
          }
        }}
        onError={() => setError((n) => n + 1)}
      />

      {error ? (
        <div role="alert">
          <p>Zvok se ni naložil.</p>
          {error >= 2 ? (
            <p className="player-sub">Napiši ZVOK v WhatsApp in ti ga pošljem tja.</p>
          ) : (
            <button type="button" className="pdim" onClick={() => audio.current?.load()}>
              Poskusi znova
            </button>
          )}
        </div>
      ) : null}

      <div className="player-controls">
        <button
          type="button"
          className="pbtn"
          aria-label="Nazaj 15 sekund"
          onClick={() => skip(-15)}
        >
          −15
        </button>
        <button
          type="button"
          className="pbtn main"
          aria-label={playing ? "Pavza" : resumeAt ? `Nadaljuj od ${fmt(resumeAt)}` : "Predvajaj"}
          onClick={toggle}
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <button
          type="button"
          className="pbtn"
          aria-label="Naprej 15 sekund"
          onClick={() => skip(15)}
        >
          +15
        </button>
      </div>
      {resumeAt && !playing ? <p className="player-sub">Nadaljuj od {fmt(resumeAt)}</p> : null}
      <input
        className="prange"
        type="range"
        min={0}
        max={dur || 0}
        step={1}
        value={pos}
        aria-label="Napredek"
        onChange={(e) => {
          if (audio.current) audio.current.currentTime = Number(e.target.value);
        }}
      />
      <div className="ptime">
        <span>{fmt(pos)}</span>
        <span>−{fmt(Math.max(0, dur - pos))}</span>
      </div>
      <div className="player-actions">
        <button type="button" className="pdim" data-full-toggle onClick={toggleFull}>
          {full ? "Zapri cel zaslon" : "Cel zaslon"}
        </button>
        <button type="button" className="pdim" onClick={() => setDim(true)}>
          Zatemni zaslon
        </button>
      </div>

      {ended ? (
        <section aria-live="polite" style={{ width: "100%", marginTop: 12 }}>
          <h2 className="player-title" style={{ fontSize: 22 }}>
            Lahko noč{name ? `, ${name}` : ""} 🌙
          </h2>
          {sent ? (
            <p className="player-sub">Hvala. Sporočilo smo prejeli.</p>
          ) : rating === -1 ? (
            <>
              <p className="player-sub">Kaj ni bilo prav?</p>
              <div className="chips">
                {REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="pchip"
                    aria-pressed={reasons.includes(r)}
                    onClick={() =>
                      setReasons((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]))
                    }
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                aria-label="Napiši več (neobvezno)"
                placeholder="Napiši več (neobvezno)"
                value={text}
                onChange={(e) => setText(e.target.value)}
                style={{
                  width: "100%",
                  marginTop: 10,
                  borderRadius: 12,
                  padding: 10,
                  minHeight: 70,
                }}
              />
              <button
                type="button"
                className="cta"
                style={{ marginTop: 10 }}
                onClick={() => sendFeedback(-1, reasons, text)}
              >
                Pošlji
              </button>
            </>
          ) : (
            <div className="chips">
              <button
                type="button"
                className="pchip"
                onClick={() => {
                  setRating(1);
                  void sendFeedback(1);
                }}
              >
                Všeč nama je
              </button>
              <button type="button" className="pchip" onClick={() => setRating(-1)}>
                Ni bilo prav
              </button>
            </div>
          )}
        </section>
      ) : null}

      {recent.length && !full ? (
        <ul className="precent">
          <li style={{ color: "#8f88c8", fontSize: 13 }}>Poslušaj spet</li>
          {recent.map((r) => (
            <li key={r.storyId}>
              <a href={`/p/${token}?s=${r.storyId}`}>
                <span aria-hidden="true">▶</span> {r.title}{" "}
                <span style={{ color: "#8f88c8" }}>· {r.worldName}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {dim ? (
        <button
          type="button"
          className="dim-overlay"
          onClick={() => setDim(false)}
          aria-label="Dotakni se za svetlobo"
        >
          <span>{playing ? "❚❚" : "▶"}</span>
          <span style={{ fontSize: 13 }}>Dotakni se za svetlobo</span>
        </button>
      ) : null}
    </div>
  );
}
