"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { hello, startLead, worldNote } from "@/modules/web/copy";
import type { PushReport, WebChild, WebStart, WebState, WebStory } from "@/modules/web/types";
import { canFullscreen, enterFullscreen, exitFullscreen } from "../p/[token]/fullscreen";
import { fmt, Player, savedPosition, savePosition } from "../p/[token]/player";
import { Crescent, Figure, hills, LineIcon, PlayIcon, Scene } from "./art";
import {
  currentSubscription,
  dropOldRegistrations,
  isIos,
  isStandalone,
  promptInstall,
  PushSetupError,
  pushArrival,
  pushNeeds,
  readInvite,
  shareApp,
  shouldInvite,
  subscribeDevice,
  subscriptionBody,
  writeInvite,
  type Invite,
} from "./device";
import {
  AskView,
  BlockedView,
  FailedView,
  InstallView,
  IphoneView,
  UnsupportedView,
} from "./notify-views";
import { Sheets, type SheetName } from "./sheets";

type View =
  | "home"
  | "settings"
  | "play"
  | "ask"
  | "iphone"
  | "install"
  | "blocked"
  | "failed"
  | "unsupported";
type Playing = {
  story: WebStory;
  childId: string | null;
  autoPlay: boolean;
  key: string;
  name: string | null;
};

export type Act = (body: Record<string, unknown>) => Promise<WebState | null>;

class Gone extends Error {}

async function post(body: Record<string, unknown>) {
  let res: Response;
  try {
    res = await fetch("/api/web", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Ni povezave. Preveri internet in poskusi znova.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Gone(data.error);
  if (!res.ok) throw new Error(data.error ?? "Nekaj je šlo narobe. Poskusi znova.");
  return data as { state: WebState | null; token?: string; push?: PushReport };
}

const positionKey = (childId: string | null, episodeId: string) =>
  `abk-web-${childId ?? "prvi"}-${episodeId}`;

/** Podpisan naslov zvoka velja 60 minut; po tem se zvok naloži znova. */
const AUDIO_FRESH_MS = 50 * 60_000;

export const childName = (c: WebChild, i: number) => c.name ?? `Otrok ${i + 1}`;

export const shortDate = (date: string) => {
  const [, m, d] = date.split("-").map(Number);
  return `${d}. ${m}.`;
};

function dayName(date: string, today: string) {
  const days = Math.round((Date.parse(today) - Date.parse(date)) / 864e5);
  if (days === 1) return "včeraj";
  if (days < 7)
    return new Date(`${date}T12:00:00Z`).toLocaleDateString("sl", {
      weekday: "long",
      timeZone: "UTC",
    });
  return shortDate(date);
}

export function WebApp({
  initial,
  start,
  defaultTime,
  pushKey,
  openChild,
  openStep,
}: {
  initial: WebState | null;
  start: WebStart;
  defaultTime: string;
  pushKey: string;
  openChild: string | null;
  openStep: "icon" | "install" | null;
}) {
  const [state, setState] = useState(initial);
  /** nav: smer prehoda; prvi izris strani ga nima, da se vsebina pokaže takoj. */
  const [{ view, nav }, setScreen] = useState<{ view: View; nav?: "forward" | "back" }>({
    view: "home",
  });
  const [cur, setCur] = useState(0);
  const [playing, setPlaying] = useState<Playing | null>(null);
  /** id loči nov list od prejšnjega, ki medtem še drsi navzdol. */
  const [sheet, setSheet] = useState<{ name: SheetName; id: number } | null>(null);
  const openSheet = (name: SheetName) => setSheet((s) => ({ name, id: (s?.id ?? 0) + 1 }));
  const [toast, setToast] = useState({ text: "", shown: false });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  /** Obvestila na tej napravi; null, dokler brskalnik tega ne pove. */
  const [device, setDevice] = useState<{ on: boolean; denied: boolean; invite: Invite } | null>(
    null,
  );
  const toastTimer = useRef(0);
  const child = state?.children[Math.min(cur, state.children.length - 1)] ?? null;

  /**
   * En zvočni element za vso aplikacijo. Ko starš zapre pravljico, ostane naložen in na mestu,
   * zato se ob nadaljevanju nič ne prenaša in ne išče znova.
   */
  const audio = useRef<HTMLAudioElement>(null);
  const cued = useRef<{ key: string; at: number } | null>(null);
  const last = useRef<Playing | null>(null);

  const cue = useCallback((childId: string | null, episodeId: string) => {
    const a = audio.current!;
    const key = positionKey(childId, episodeId);
    if (cued.current?.key === key && !a.error && Date.now() - cued.current.at < AUDIO_FRESH_MS) {
      if (a.ended) a.currentTime = 0;
      return;
    }
    a.src = `/api/web/audio/${episodeId}${childId ? `?child=${childId}` : ""}`;
    cued.current = { key, at: Date.now() };
  }, []);

  const stop = useCallback(() => {
    const a = audio.current;
    if (!a || !cued.current) return;
    a.pause();
    savePosition(cued.current.key, a);
  }, []);

  // Današnja pravljica se naloži že na prvem zaslonu, na mestu, kjer je starš ostal.
  const today = view === "home" && device ? child?.today : null;
  const todayId = today && today.status !== "done" ? today.episodeId : null;
  const childId = child?.id ?? null;
  useEffect(() => {
    if (!todayId || cued.current) return;
    const net = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (net?.saveData) return;
    cue(childId, todayId);
    const from = savedPosition(positionKey(childId, todayId));
    if (from) audio.current!.currentTime = from;
  }, [todayId, childId, cue]);

  /** Besedilo ostane, dokler sporočilo ne zbledi. */
  const hideToast = useCallback(() => setToast((t) => (t.shown ? { ...t, shown: false } : t)), []);
  const say = useCallback(
    (text: string) => {
      window.clearTimeout(toastTimer.current);
      setToast({ text, shown: true });
      toastTimer.current = window.setTimeout(hideToast, 4500);
    },
    [hideToast],
  );

  /** Dejanje na strežniku; napaka se vrne klicatelju. Izbrisan profil vrne na začetek. */
  const act: Act = useCallback(async (body) => {
    try {
      const { state: next } = await post(body);
      if (next) setState(next);
      return next;
    } catch (e) {
      if (e instanceof Gone) window.location.assign("/app");
      throw e;
    }
  }, []);

  const go = useCallback(
    (next: View) => {
      hideToast();
      setScreen((s) =>
        s.view === next
          ? s
          : { view: next, nav: next === "home" || s.view === "install" ? "back" : "forward" },
      );
      window.scrollTo(0, 0);
      // Tipka Nazaj na telefonu vrne na prvi zaslon in ne zapre aplikacije.
      if (next !== "home" && !window.history.state?.abk)
        window.history.pushState({ abk: true }, "");
      if (next === "home" && window.history.state?.abk) window.history.back();
    },
    [hideToast],
  );

  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const onInstalled = () => {
      setInstalled(true);
      say("Abrakadabrica je nameščena. Odpri jo z ikone na začetnem zaslonu.");
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, [say]);

  const install = async () => {
    if (await promptInstall()) return;
    // Profil je nastal šele na tej strani: ikona na iPhonu dobi osebni naslov po polnem prenosu.
    if (isIos() && !initial) window.location.assign("/app?step=install");
    else go("install");
  };

  const setInvite = useCallback(
    (invite: Invite, patch: { on?: boolean; denied?: boolean } = {}) => {
      writeInvite(invite);
      setDevice((d) => ({ on: false, denied: false, ...d, ...patch, invite }));
    },
    [],
  );

  /**
   * Poveže napravo s strežnikom. Naročnino, ki je potisna storitev ali strežnik ne pozna več,
   * enkrat zamenja z novo. silent: obisk aplikacije, brez potrditvenega obvestila.
   */
  const turn = useRef<Promise<unknown>>(Promise.resolve());
  const connect = useCallback(
    (silent: boolean) => {
      const run = turn.current.then(() => link(silent));
      turn.current = run.catch(() => {}); // vklop in obisk se ne smeta prehitevati
      return run;

      async function link(silent: boolean) {
        const had = await currentSubscription().catch(() => null);
        const send = async () => {
          const sub = await subscribeDevice(pushKey);
          return post({ action: "subscribe", subscription: subscriptionBody(sub), silent });
        };
        let r = await send();
        if (r.push === "gone" || (had && r.push === "new")) {
          await (await currentSubscription())?.unsubscribe();
          r = await send();
        }
        if (r.push === "gone") throw new Error("Potisna storitev naročnine ne sprejme.");
        if (r.state) setState(r.state);
        await dropOldRegistrations((endpoint) => post({ action: "unsubscribe", endpoint })).catch(
          () => {},
        );
        return r;
      }
    },
    [pushKey],
  );

  /**
   * Ob obisku preveri, ali so obvestila na napravi res še vklopljena: dovoljenje se lahko spremeni
   * v nastavitvah telefona, naročnina pa izgine v ozadju.
   */
  const syncDevice = useCallback(async () => {
    const invite = readInvite();
    const needs = pushNeeds();
    const sub = needs === "granted" ? await currentSubscription().catch(() => null) : null;
    const on = needs === "granted" && (invite.choice === "on" || Boolean(sub && !invite.choice));
    setDevice({ on, denied: needs === "denied", invite });
    if (on && pushKey)
      void connect(true).catch(async () => {
        // Brez povezave ostane, kot je; brez naročnine mora starš tapniti še enkrat.
        if (!(await currentSubscription().catch(() => null)))
          setDevice((d) => d && { ...d, on: false });
      });
    return { invite, needs, on };
  }, [connect, pushKey]);

  // Naprava: dovoljenje, naročnina in kam nas je pripeljalo obvestilo ali ikona
  useEffect(() => {
    if (!initial) return;
    let live = true;
    void (async () => {
      const { invite, needs } = await syncDevice();
      if (!live) return;

      const target = initial.children.findIndex((c) => c.id === openChild);
      const story = initial.children[target]?.today;
      if (openChild || openStep) window.history.replaceState(null, "", "/app");
      if (target >= 0) setCur(target);
      if (story && story.status !== "done") open(initial.children[target], story, false);
      else if (openStep === "icon" && needs === "iphone") go("iphone");
      else if (openStep === "install" && !isStandalone()) go("install");
      else if (isIos() && isStandalone() && needs === "ask" && shouldInvite(invite, initial.heard))
        go("ask");
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- samo ob odprtju strani
  }, []);

  useEffect(() => {
    const onPop = () => {
      if (window.history.state?.abk) return;
      stop();
      setPlaying(null);
      setSheet(null);
      setScreen((s) => (s.view === "home" ? s : { view: "home", nav: "back" }));
      void exitFullscreen(document);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [stop]);

  // Aplikacija z ikone ostane odprta čez noč: ob vrnitvi pokaže pravljico novega dne
  const idle = Boolean(state) && view !== "play";
  useEffect(() => {
    if (!idle) return;
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      void act({ action: "state" }).catch(() => {});
      void syncDevice();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [idle, act, syncDevice]);

  /** Klicati neposredno iz tapa: zvok in cel zaslon brskalnik dovoli samo takrat. */
  function open(c: WebChild | null, story: WebStory, autoPlay = true) {
    const next = {
      story,
      childId: c?.id ?? null,
      autoPlay,
      key: positionKey(c?.id ?? null, story.episodeId),
      name: c?.name ?? null,
    };
    cue(next.childId, story.episodeId);
    last.current = next;
    if (!autoPlay) {
      setPlaying(next);
      go("play");
      return;
    }
    flushSync(() => {
      setPlaying(next);
      go("play");
    });
    if (window.matchMedia("(pointer: coarse)").matches && canFullscreen(document))
      void enterFullscreen(document);
  }

  /** Prvi tap je privolitev; profil nastane vzporedno s predvajanjem. */
  const beginning = useRef<Promise<WebState> | null>(null);
  function begin(item: WebStart[number]) {
    beginning.current = post({ action: "begin", worldId: item.world.id }).then((r) => r.state!);
    beginning.current.catch(() => {});
    open(null, item.story);
  }

  const startStory = async (): Promise<string> => {
    const { story, childId } = playing!;
    let id = childId;
    if (!id) {
      const s = await (beginning.current ??= post({ action: "begin" }).then((r) => r.state!)).catch(
        (e) => {
          beginning.current = null;
          throw e;
        },
      );
      id = s.children[0].id;
      // Profil je nastal med predvajanjem: mesto poslušanja odslej pripada otroku.
      const own = { childId: id, key: positionKey(id, story.episodeId) };
      const old = positionKey(null, story.episodeId);
      if (cued.current?.key === old) {
        cued.current.key = own.key;
        savePosition(own.key, audio.current!);
      }
      if (last.current?.key === old) last.current = { ...last.current, ...own };
      setPlaying((p) => (p?.key === old ? { ...p, ...own } : p));
    }
    const r = await post({ action: "play", childId: id, episodeId: story.episodeId });
    setState(r.state);
    return r.token!;
  };

  const close = (finished: boolean) => {
    stop();
    void exitFullscreen(document);
    const episodeId = playing?.story.episodeId;
    setPlaying(null);
    if (!state) {
      // Profil še ni nastal (brez povezave): začetni zaslon ostane.
      go("home");
      return;
    }
    if (finished)
      setState({
        ...state,
        children: state.children.map((c) =>
          c.today && c.today.episodeId === episodeId && c.today.status === "started"
            ? { ...c, today: { ...c.today, status: "done" } }
            : c,
        ),
      });
    const invite = device?.invite ?? readInvite();
    if (!device) setInvite(invite, { denied: pushNeeds() === "denied" });
    if (shouldInvite(invite, state.heard) && ["ask", "iphone"].includes(pushNeeds())) go("ask");
    else go("home");
  };

  /** Vprašanje telefona pride šele po tapu na naš gumb: zavrnitve stran ne more več ponoviti. */
  const enablePush = async () => {
    const needs = pushNeeds();
    if (needs === "iphone") {
      // Poln prenos strani, da ikona dobi osebni začetni naslov iz manifesta.
      window.location.assign("/app?step=icon");
      return;
    }
    if (needs === "unsupported" || !pushKey) return go("unsupported");
    if (needs === "denied") return go("blocked");
    setBusy(true);
    try {
      const permission = needs === "granted" ? "granted" : await Notification.requestPermission();
      if (permission === "denied") {
        setInvite(device?.invite ?? readInvite(), { denied: true });
        return go("blocked");
      }
      if (permission !== "granted") {
        say("Obvestila še niso vklopljena. Tapni še enkrat in izberi Dovoli.");
        return;
      }
      const arrived = pushArrival();
      const { state: s, push } = await connect(false);
      setInvite({ ...(device?.invite ?? readInvite()), choice: "on" }, { on: true, denied: false });
      if (view !== "settings") go("home");
      say(`Obvestila so vklopljena. Obvestim te ${s!.nextNotice} ob ${s!.time}.`);
      void arrived.then((ok) => {
        if (push !== "sent" || !ok)
          say("Potrditveno obvestilo še ni prišlo. Preizkusi ga v nastavitvah pod Obvestila.");
      });
    } catch (e) {
      const { step, cause } =
        e instanceof PushSetupError ? e : { step: "server", cause: e as Error };
      void post({
        action: "pushProblem",
        step,
        name: String(cause.name).slice(0, 60),
        message: String(cause.message).slice(0, 300),
      }).catch(() => {});
      if (step === "server") say(cause.message);
      else {
        setProblem(`${step}: ${cause.name}`);
        go("failed");
      }
    } finally {
      setBusy(false);
    }
  };

  /** Poskusno obvestilo: pove, ali je res prišlo do te naprave. */
  const testPush = async (): Promise<string> => {
    const arrived = pushArrival();
    const where = isIos() ? "Abrakadabrica" : "brskalnik";
    const { push } = await connect(false);
    if (push === "sent" && (await arrived))
      return `Obvestilo je prišlo na to napravo. Če ga ne vidiš, v nastavitvah telefona preveri, da ima ${where} dovoljena obvestila in da ni vklopljen način Ne moti.`;
    return "Obvestilo še ni prišlo. Preveri internet in varčevanje z baterijo, nato poskusi znova.";
  };

  const disablePush = async () => {
    const sub = await currentSubscription().catch(() => null);
    if (sub) {
      await act({ action: "unsubscribe", endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    await dropOldRegistrations((endpoint) => post({ action: "unsubscribe", endpoint })).catch(
      () => {},
    );
    setInvite({ ...(device?.invite ?? readInvite()), choice: "off" }, { on: false });
    say("Velja, brez obvestil. Pravljica te vedno čaka tukaj.");
  };

  const later = () => {
    const invite = device?.invite ?? readInvite();
    const asks = invite.asks + 1;
    setInvite({ ...invite, asks, askedAt: state?.heard ?? 0 });
    go("home");
    if (asks > 1) say("Velja. Obvestila lahko vklopiš v nastavitvah.");
  };

  const kids =
    state && state.children.length > 1 ? (
      <div className="w-kids" role="group" aria-label="Za koga?">
        {state.children.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className="w-ghost"
            aria-pressed={c === child}
            onClick={() => setCur(i)}
          >
            {childName(c, i)}
          </button>
        ))}
      </div>
    ) : null;

  let body: React.ReactNode;
  if (view === "play" && playing) {
    const { story } = playing;
    body = (
      <Player
        key={story.episodeId}
        token={null}
        storyId={null}
        title={story.title}
        subtitle={[playing.name ? `Za ${playing.name}` : null, story.worldName]
          .filter(Boolean)
          .join(" · ")}
        worldName={story.worldName}
        name={playing.name ?? "malček"}
        recent={[]}
        web={{
          audio,
          positionKey: playing.key,
          autoPlay: playing.autoPlay,
          art: <Figure slug={story.worldSlug} />,
          start: startStory,
          onClose: close,
        }}
      />
    );
  } else if (!state || !child) {
    body = <StartView start={start} time={defaultTime} onBegin={begin} />;
  } else if (view === "ask") {
    body = (
      <AskView
        time={state.time}
        name={child.name}
        again={(device?.invite.asks ?? 0) > 0}
        waitsToday={state.children.some((c) => c.today?.status === "waiting")}
        busy={busy}
        onEnable={enablePush}
        onTime={() => openSheet("time")}
        onLater={later}
      />
    );
  } else if (view === "iphone") {
    body = <IphoneView onBack={() => go("home")} onLater={later} />;
  } else if (view === "install") {
    body = <InstallView link={personalLink(state)} say={say} onBack={() => go("settings")} />;
  } else if (view === "blocked") {
    body = (
      <BlockedView
        onBack={() => go("home")}
        onCheck={() => {
          if (pushNeeds() === "denied") say("Obvestila so še vedno blokirana.");
          else void enablePush();
        }}
      />
    );
  } else if (view === "failed") {
    body = <FailedView code={problem} busy={busy} onBack={() => go("home")} onRetry={enablePush} />;
  } else if (view === "unsupported") {
    body = <UnsupportedView link={personalLink(state)} say={say} onBack={() => go("home")} />;
  } else if (view === "settings") {
    const row = (name: SheetName, label: string, value = "") => (
      <button type="button" onClick={() => openSheet(name)}>
        <b>{label}</b>
        <span>{value}</span>
      </button>
    );
    body = (
      <div>
        <header className="w-top w-back">
          <button type="button" className="w-icon" aria-label="Nazaj" onClick={() => go("home")}>
            <LineIcon name="back" />
          </button>
          <h1>Nastavitve</h1>
        </header>
        <div className="w-set">
          {kids ?? <h2>Otrok</h2>}
          <div className="w-rows">
            {row("name", "Ime otroka", child.name ?? "Dodaj")}
            {row("world", "Svet pravljic", child.worldName)}
            {state.children.length < 3 ? row("add", "Dodaj otroka") : null}
          </div>
          <h2>Obvestilo o novi pravljici</h2>
          <div className="w-rows">
            {row(
              "push",
              "Obvestila",
              device?.on ? "Vklopljena" : device?.denied ? "Blokirana" : "Izklopljena",
            )}
            {device?.on ? (
              <>
                {row("time", "Ura", state.time)}
                {row(
                  "pause",
                  "Premor",
                  !state.pausedUntil
                    ? "Ne"
                    : state.pausedUntil === "forever"
                      ? "Do preklica"
                      : `Do ${shortDate(state.pausedUntil)}`,
                )}
              </>
            ) : null}
          </div>
          <h2>Drugo</h2>
          <div className="w-rows">
            {installed || isStandalone() ? null : (
              <button type="button" onClick={() => void install()}>
                <b>Namesti aplikacijo</b>
                <span>Na začetni zaslon</span>
              </button>
            )}
            <button type="button" onClick={() => void shareApp(say)}>
              <b>Povej naprej</b>
              <span>Pošlji povezavo</span>
            </button>
            {row("feedback", "Kako nam gre?")}
            {row("help", "Pomoč in kontakt")}
            {row("remove", "Izbriši podatke")}
          </div>
        </div>
      </div>
    );
  } else {
    body = (
      <HomeView
        state={state}
        child={child}
        kids={kids}
        device={device}
        onOpen={(story) => open(child, story)}
        onShare={() => void shareApp(say)}
        onSettings={() => go("settings")}
        onWorld={async (worldId) => {
          try {
            await act({ action: "world", childId: child.id, worldId });
          } catch (e) {
            say((e as Error).message);
          }
        }}
        onEnable={enablePush}
        onResume={async () => {
          try {
            const s = await act({ action: "pause", days: 0 });
            say(`Obvestila so spet vklopljena, ob ${s!.time}.`);
          } catch (e) {
            say((e as Error).message);
          }
        }}
      />
    );
  }

  /** Predvajanje z zaklenjenega zaslona ali slušalk po izhodu iz pravljice jo spet odpre. */
  const onPlay = () => {
    if (playing || !last.current || audio.current!.paused) return;
    setPlaying({ ...last.current, autoPlay: false });
    go("play");
  };

  return (
    <>
      <div key={view} className="w-view" data-nav={nav}>
        {body}
      </div>
      <audio ref={audio} preload="auto" onPlay={onPlay} />
      {state && child && sheet ? (
        <Sheets
          key={sheet.id}
          name={sheet.name}
          state={state}
          child={child}
          pushOn={Boolean(device?.on)}
          act={act}
          say={say}
          link={personalLink(state)}
          onClose={() => setSheet((s) => (s?.id === sheet.id ? null : s))}
          onAdded={() => {
            setCur(state.children.length);
            go("home");
          }}
          onEnable={enablePush}
          onDisable={disablePush}
          onTest={testPush}
          onDeleted={async () => {
            const sub = await currentSubscription().catch(() => null);
            await sub?.unsubscribe().catch(() => {});
            clearLocal();
            window.location.assign("/app");
          }}
        />
      ) : null}
      <div className="w-toast" role="status" data-shown={toast.shown}>
        {toast.text}
      </div>
    </>
  );
}

const personalLink = (state: WebState) => `/app/open?k=${encodeURIComponent(state.key)}`;

/** Po izbrisu na napravi ne ostane mesto poslušanja ali izbira obvestil. */
function clearLocal() {
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith("abk-web-")) localStorage.removeItem(k);
  } catch {
    /* zasebno okno */
  }
}

function StartView({
  start,
  time,
  onBegin,
}: {
  start: WebStart;
  time: string;
  onBegin: (item: WebStart[number]) => void;
}) {
  return (
    <div className="w-start">
      <header className="w-top">
        <Crescent />
        <span className="display">Abrakadabrica</span>
      </header>
      <div className="w-pad">
        <h1>Vsak večer nova pravljica za lahko noč</h1>
        <p className="w-lead">{startLead(time)}</p>
        {start.length ? (
          <>
            <button type="button" className="w-pill" onClick={() => onBegin(start[0])}>
              <PlayIcon />
              Poslušaj prvo pravljico
            </button>
            <p className="w-fine">
              Brez prijave in aplikacije. S tapom sprejmeš{" "}
              <a href="/zasebnost">politiko zasebnosti</a>.
            </p>
          </>
        ) : (
          <p className="w-lead">Prva pravljica še nastaja. Vrni se jutri.</p>
        )}
      </div>
      {start.length > 1 ? (
        <div className="w-pick">
          <p>Ali izberi svet</p>
          <div>
            {start.map((s) => (
              <button key={s.world.id} type="button" onClick={() => onBegin(s)}>
                <Figure slug={s.world.slug} />
                {s.world.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="w-start-scene">
          <Scene slug={start[0]?.world.slug ?? "sepetajoci-gozd"} />
        </div>
      )}
    </div>
  );
}

function HomeView({
  state,
  child,
  kids,
  device,
  onOpen,
  onShare,
  onSettings,
  onWorld,
  onEnable,
  onResume,
}: {
  state: WebState;
  child: WebChild;
  kids: React.ReactNode;
  device: { on: boolean; invite: Invite } | null;
  onOpen: (story: WebStory) => void;
  onShare: () => void;
  onSettings: () => void;
  onWorld: (worldId: string) => Promise<void>;
  onEnable: () => void;
  onResume: () => void;
}) {
  const t = child.today;
  // Mesto poslušanja pozna samo naprava; prvi izris je enak strežniškemu.
  const at = t && device ? savedPosition(positionKey(child.id, t.episodeId)) : 0;
  const done = t?.status === "done" && !at;
  const paused = device?.on && state.pausedUntil;
  const lost = device?.invite.choice === "on" && !device.on;
  /** Izbrani svet se označi takoj ob tapu, strežnik ga potrdi pozneje. */
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = state.worlds.find((w) => w.id === child.worldId);
  // Po poslušanju prizor kaže svet, v katerega gresta jutri, zato se ob izbiri zamenja.
  const slug = (done && chosen?.slug) || (t?.worldSlug ?? "sepetajoci-gozd");
  const note = worldNote(child);
  const [busy, setBusy] = useState(false);
  const pick = async (worldId: string) => {
    if (busy || worldId === child.worldId) return;
    setPicked(worldId);
    setBusy(true);
    await onWorld(worldId);
    setBusy(false);
  };
  return (
    <div className="w-home" style={{ background: hills(slug)[1] }}>
      <div className="w-sky">
        <header className="w-top">
          <Crescent />
          <span className="display">Abrakadabrica</span>
          <button type="button" className="w-icon" aria-label="Povej naprej" onClick={onShare}>
            <LineIcon name="send" />
          </button>
          <button type="button" className="w-icon" aria-label="Nastavitve" onClick={onSettings}>
            <LineIcon name="settings" />
          </button>
        </header>
        {kids}
        {paused ? (
          <div className="w-strip">
            <span>
              {state.pausedUntil === "forever"
                ? "Obvestila so ustavljena"
                : `Obvestila počivajo do ${shortDate(state.pausedUntil!)}`}
            </span>
            <button type="button" className="w-link" onClick={onResume}>
              Vklopi
            </button>
          </div>
        ) : device &&
          !device.on &&
          device.invite.choice !== "off" &&
          state.heard > 0 &&
          (device.invite.asks < 2 || lost) ? (
          <div className="w-strip">
            <span>
              {lost
                ? "Obvestila na tej napravi ne delujejo več"
                : "Vklopi obvestila, da izveš za novo pravljico"}
            </span>
            <button type="button" className="w-link" onClick={onEnable}>
              Vklopi
            </button>
          </div>
        ) : null}
        <div key={slug} className={picked ? "w-swap" : undefined}>
          <Scene slug={slug} />
        </div>
      </div>
      <div className="w-tonight">
        <p className="w-hi">{hello(child.name)}</p>
        {!t ? (
          <>
            <h1>Nova pravljica še nastaja</h1>
            <p className="w-tease">Vrni se jutri zvečer.</p>
          </>
        ) : done ? (
          <>
            <h1>Za danes je to vse</h1>
            <p className="w-tease">
              Naslednja te čaka jutri.
              {device?.on && !state.pausedUntil ? ` Obvestim te ob ${state.time}.` : ""}
            </p>
            <button type="button" className="w-ghost" onClick={() => onOpen(t)}>
              Poslušaj še enkrat
            </button>
          </>
        ) : (
          <>
            <h1>{t.title}</h1>
            <p className="w-tease">{t.teaser}</p>
            <button type="button" className="w-pill" onClick={() => onOpen(t)}>
              <PlayIcon />
              {at ? `Nadaljuj od ${fmt(at)}` : "Poslušaj"}
            </button>
          </>
        )}
        {state.worlds.length > 1 ? (
          <div className="w-worlds">
            <h2 id="w-worlds">
              {t && t.status !== "waiting"
                ? "V kateri svet gremo jutri?"
                : "V kateri svet gremo danes?"}
            </h2>
            <div role="group" aria-labelledby="w-worlds">
              {state.worlds.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={w.id === (busy ? picked : child.worldId)}
                  onClick={() => void pick(w.id)}
                >
                  <Figure slug={w.slug} />
                  {w.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="w-only">{t?.worldName}</p>
        )}
        <p className="w-next" role="note" aria-live="polite" aria-busy={busy}>
          {note}
        </p>
      </div>
      {child.recent.length ? (
        <section className="w-again">
          <h2>Poslušaj spet</h2>
          <ul>
            {child.recent.map((r) => (
              <li key={r.date}>
                <button type="button" onClick={() => onOpen(r)}>
                  <PlayIcon size={22} />
                  <span>
                    {r.title}
                    <small>
                      {r.worldName}, {dayName(r.date, state.today)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
