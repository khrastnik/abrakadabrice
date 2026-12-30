"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  FULLSCREEN_EVENTS,
  canFullscreen,
  enterFullscreen,
  exitFullscreen,
  isFullscreen,
} from "./fullscreen";

/** Shranjeno mesto poslušanja v sekundah; 0, če ga ni ali je shramba zaprta. */
export function savedPosition(key: string): number {
  try {
    const s = Number(localStorage.getItem(key));
    return s > 5 ? s : 0;
  } catch {
    return 0;
  }
}

/** Shrani točno mesto. Pred začetkom ali po koncu pravljice ne spremeni ničesar. */
export function savePosition(key: string, a: HTMLAudioElement) {
  if (a.ended || a.currentTime < 1) return;
  try {
    localStorage.setItem(key, String(Math.floor(a.currentTime)));
  } catch {
    /* zasebno okno */
  }
}

const REASONS = ["Prestrašljivo", "Predolgo", "Dolgočasno", "Zvok", "Glas", "Drugo"];
export const fmt = (s: number) =>
  Number.isFinite(s)
    ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
    : "0:00";

/** Predvajalnik v spletni aplikaciji: žeton nastane šele, ko se pravljica res začne. */
export type WebPlayback = {
  /** Element živi v aplikaciji, ne v predvajalniku: po vrnitvi nadaljuje brez nalaganja. */
  audio: RefObject<HTMLAudioElement | null>;
  positionKey: string;
  /** Začni takoj; starš je pravkar tapnil gumb. */
  autoPlay: boolean;
  art: ReactNode;
  /** Zabeleži začetek in vrne žeton za dogodke in oceno. */
  start: () => Promise<string>;
  onClose: (finished: boolean) => void;
};

type Props = {
  token: string | null;
  web?: WebPlayback;
  /** Izbrana prejšnja pravljica; null = tista iz povezave. */
  storyId: string | null;
  title: string;
  subtitle: string;
  worldName: string;
  name: string | null;
  recent: { storyId: string; title: string; worldName: string }[];
};

/** Nočni predvajalnik (PRD: Predvajalnik): en gumb, ±15 s, zatemnitev, ocena po koncu. */
export function Player({ token, web, storyId, title, subtitle, worldName, name, recent }: Props) {
  const own = useRef<HTMLAudioElement>(null);
  const audio = web?.audio ?? own;
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  /** Mesto pod prstom med vlečenjem drsnika; zvok skoči šele, ko ga starš spusti. */
  const [drag, setDrag] = useState<number | null>(null);
  const range = useRef<HTMLInputElement>(null);
  const [dim, setDim] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState(false);
  /** Dotik med predvajanjem začne odštevanje do zatemnitve znova. */
  const [touches, setTouches] = useState(0);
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
  const key = web?.positionKey ?? `abk-pos-${token}${storyId ? `-${storyId}` : ""}`;
  const started = useRef<Promise<string> | null>(null);
  const start = web?.start;

  /** Žeton iz povezave ali tisti, ki nastane ob začetku; po napaki poskusi ob naslednjem dogodku. */
  const getToken = useCallback((): Promise<string> => {
    if (token) return Promise.resolve(token);
    if (!start) return Promise.reject(new Error("Brez žetona"));
    started.current ??= start().catch((e) => {
      started.current = null;
      throw e;
    });
    return started.current;
  }, [token, start]);

  const event = useCallback(
    (e: string, position?: number) => {
      if (sentMarks.current.has(e) && e !== "play") return;
      sentMarks.current.add(e);
      if (!token && e === "open") return; // odprtje spletne aplikacije še ni pravljica
      void getToken()
        .then((t) =>
          fetch(`/api/player/${t}/event${query}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ event: e, position }),
            keepalive: true,
          }),
        )
        .catch(() => {});
    },
    [token, getToken, query],
  );

  useEffect(() => {
    event("open");
    const saved = savedPosition(key);
    if (saved && audio.current?.paused) setResumeAt(saved);
  }, [event, key, audio]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- skip bere samo element
  }, [title, worldName, audio]);

  // Zatemnitev po 10 s predvajanja brez dotika; tudi vsakič, ko starš zaslon spet osvetli
  useEffect(() => {
    if (!playing || dim) return;
    const t = window.setTimeout(() => setDim(true), 10_000);
    return () => window.clearTimeout(t);
  }, [playing, dim, touches]);
  const touched = () => setTouches((n) => n + 1);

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
    if (a) seek(Math.max(0, Math.min(a.duration || 0, a.currentTime + d)));
  };

  const seek = useCallback(
    (to: number) => {
      if (audio.current) audio.current.currentTime = to;
      setPos(to);
      setDrag(null);
    },
    [audio],
  );

  // React `onChange` je dogodek `input` (vsak premik); `change` pride ob spustu ali tipki.
  useEffect(() => {
    const el = range.current!;
    const release = () => seek(Number(el.value));
    el.addEventListener("change", release);
    return () => el.removeEventListener("change", release);
  }, [seek]);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      const from = resumeAt ?? savedPosition(key);
      if (from && a.currentTime < 1) {
        a.currentTime = from;
        setPos(from);
      }
      setResumeAt(null);
      try {
        await a.play();
        setError(false);
        event("play", a.currentTime);
      } catch (e) {
        // Brskalnik ni dovolil samodejnega začetka ali je predvajanje prekinil starš: ostane gumb.
        if (["NotAllowedError", "AbortError"].includes((e as Error).name)) return;
        setError(true);
      }
    } else {
      a.pause();
      savePosition(key, a); // dogodek »pause« pride pozneje, starš pa lahko stran takoj zapre
    }
  };

  /** Zvok naloži znova in nadaljuje, kjer je starš ostal. */
  const retry = () => {
    audio.current?.load();
    void toggle();
  };

  const onTime = (a: HTMLAudioElement) => {
    setPos(a.currentTime);
    const pct = a.duration ? a.currentTime / a.duration : 0;
    for (const p of [25, 50, 75]) if (pct * 100 >= p) event(`progress_${p}`, a.currentTime);
    if (Math.floor(a.currentTime) % 5 === 0) savePosition(key, a);
  };

  const onEnded = (a: HTMLAudioElement) => {
    setPlaying(false);
    setEnded(true);
    event("complete", a.duration);
    try {
      localStorage.removeItem(key);
    } catch {
      /* zasebno okno */
    }
  };

  const on = useRef({ onTime, onEnded, key });
  useLayoutEffect(() => {
    on.current = { onTime, onEnded, key };
  });

  // Element je lahko že naložen ali že predvaja, zato najprej prevzame njegovo stanje.
  useLayoutEffect(() => {
    const a = audio.current;
    if (!a) return;
    const ready = () => setDur(a.duration || 0);
    const handlers: Record<string, () => void> = {
      loadedmetadata: ready,
      timeupdate: () => on.current.onTime(a),
      play: () => setPlaying(true),
      pause: () => {
        setPlaying(false);
        savePosition(on.current.key, a);
      },
      ended: () => on.current.onEnded(a),
      error: () => {
        setPlaying(false);
        setError(true);
      },
    };
    for (const [name, fn] of Object.entries(handlers)) a.addEventListener(name, fn);
    ready();
    setPos(a.currentTime);
    setPlaying(!a.paused);
    return () => {
      for (const [name, fn] of Object.entries(handlers)) a.removeEventListener(name, fn);
    };
  }, [audio]);

  // Še v istem tapu, s katerim je starš odprl pravljico; pozneje ga brskalnik ne dovoli.
  const autoPlay = web?.autoPlay;
  useLayoutEffect(() => {
    if (autoPlay) void toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- samo ob odprtju
  }, []);

  const sendFeedback = async (r: 1 | -1, rs: string[] = [], t = "") => {
    setSent(true);
    const id = await getToken().catch(() => null);
    if (!id) return;
    await fetch(`/api/player/${id}/feedback${query}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating: r, reasons: rs, text: t || undefined }),
    });
  };

  const at = drag ?? pos;
  // V aplikaciji je razporeditev ves čas ista, da vklop celega zaslona ničesar ne premakne.
  const wide = full || Boolean(web);
  return (
    <div
      className={wide ? "player player-full" : "player"}
      onClick={autoFull}
      onPointerDown={touched}
      onKeyDown={touched}
    >
      {web ? (
        <button
          type="button"
          className="player-back"
          aria-label="Nazaj"
          onClick={() => web.onClose(ended)}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M15 5l-7 7 7 7"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ) : (
        <div className="player-brand">
          <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#8f88c8" />
          </svg>
          Abrakadabrica
        </div>
      )}
      <div className="player-cover" aria-hidden="true">
        {web?.art ?? (
          <svg width="120" height="120" viewBox="0 0 32 32">
            <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F6C96B" />
          </svg>
        )}
      </div>
      <h1 className="player-title">{title}</h1>
      <p className="player-sub">{subtitle}</p>

      {web ? null : (
        <audio ref={own} src={`/api/player/${token}/audio${query}`} preload="metadata" />
      )}

      {error ? (
        <div role="alert">
          <p>Zvok se ni naložil.{web ? " Preveri povezavo." : ""}</p>
          <button type="button" className="pdim" onClick={retry}>
            Poskusi znova
          </button>
          {web ? null : <p className="player-sub">Napiši ZVOK v WhatsApp in ti ga pošljem tja.</p>}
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
        ref={range}
        className="prange"
        type="range"
        min={0}
        max={dur || 0}
        step={1}
        value={at}
        aria-label="Napredek"
        onChange={(e) => setDrag(Number(e.target.value))}
      />
      <div className="ptime">
        <span>{fmt(at)}</span>
        <span>−{fmt(Math.max(0, dur - at))}</span>
      </div>
      <div className="player-actions">
        {!web || canFullscreen(document) ? (
          <button type="button" className="pdim" data-full-toggle onClick={toggleFull}>
            {full ? "Zapri cel zaslon" : "Cel zaslon"}
          </button>
        ) : null}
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
          {web ? (
            <button
              type="button"
              className="pdim"
              style={{ marginTop: 18 }}
              onClick={() => web.onClose(true)}
            >
              Naprej
            </button>
          ) : null}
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

      <button
        type="button"
        className="dim-overlay"
        data-on={dim}
        onClick={() => setDim(false)}
        aria-label="Dotakni se za svetlobo"
      >
        <svg width="40" height="40" viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z"
            fill="currentColor"
          />
        </svg>
        <span style={{ fontSize: 13 }}>Dotakni se za svetlobo</span>
      </button>
    </div>
  );
}
