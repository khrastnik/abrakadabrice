import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CONTACT_EMAIL } from "@/config/contact";
import type { WebChild, WebState } from "@/modules/web/types";
import { Figure, LineIcon } from "./art";
import { CopyLink } from "./notify-views";
import type { Act } from "./web-app";

export type SheetName =
  "world" | "time" | "name" | "add" | "push" | "pause" | "feedback" | "help" | "remove";

const TITLES: Record<SheetName, string> = {
  world: "Druga tema",
  time: "Ura obvestila",
  name: "Ime otroka",
  add: "Dodaj otroka",
  push: "Obvestila",
  pause: "Premor",
  feedback: "Kako nam gre?",
  help: "Pomoč in kontakt",
  remove: "Izbrišem vse podatke?",
};
const HOURS = ["18:30", "19:00", "19:15", "19:30", "19:45", "20:00", "20:15", "20:30", "21:00"];

const Option = ({
  title,
  text,
  checked,
  art,
  disabled,
  onClick,
}: {
  title: string;
  text?: string;
  checked?: boolean;
  art?: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    className="w-opt"
    aria-pressed={checked}
    disabled={disabled}
    onClick={onClick}
  >
    {art}
    <span>
      <b>{title}</b>
      {text ? <small>{text}</small> : null}
    </span>
  </button>
);

/** Izbire v listu od spodaj; <dialog> poskrbi za fokus in tipko Esc. */
export function Sheets({
  name,
  state,
  child,
  pushOn,
  act,
  say,
  link,
  onClose,
  onAdded,
  onEnable,
  onDisable,
  onTest,
  onDeleted,
}: {
  name: SheetName;
  state: WebState;
  child: WebChild;
  pushOn: boolean;
  act: Act;
  say: (text: string) => void;
  link: string;
  onClose: () => void;
  onAdded: () => void;
  onEnable: () => void;
  onDisable: () => void;
  onTest: () => Promise<string>;
  onDeleted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const close = () => dialog.current?.close();
  /** List izgine s strani šele, ko zdrsne navzdol; brez podpore za prehod takoj. */
  const closed = async (d: HTMLDialogElement) => {
    await Promise.allSettled((d.getAnimations?.() ?? []).map((a) => a.finished));
    onClose();
  };

  const run = async (body: Record<string, unknown>, done: (s: WebState | null) => void) => {
    setBusy(true);
    setError("");
    try {
      done(await act(body));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const save = (body: Record<string, unknown>, text: (s: WebState) => string) =>
    run(body, (s) => {
      close();
      say(text(s!));
    });
  const field = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return String(new FormData(e.currentTarget).get("v") ?? "").trim();
  };
  const setTime = (time: string) =>
    save({ action: "time", time }, (s) =>
      pushOn ? `Velja. Od ${s.nextNotice} te obvestim ob ${s.time}.` : `Velja, ob ${s.time}.`,
    );
  const setPause = (days: number | null) =>
    save({ action: "pause", days }, (s) =>
      days === 0
        ? `Obvestila so spet vklopljena, ob ${s.time}.`
        : "Velja. Obvestila počivajo, pravljica te počaka.",
    );
  const started = child.today && child.today.status !== "waiting";

  const content: Record<SheetName, () => { text: string; body: ReactNode }> = {
    world: () => ({
      text:
        state.worlds.length < 2
          ? "Drugi svetovi še nastajajo."
          : started
            ? "Nov svet začneva z jutrišnjo pravljico."
            : "Zamenjava velja takoj. Napredek v prejšnjem svetu ostane.",
      body: state.worlds.map((w) => (
        <Option
          key={w.id}
          title={w.name}
          text={w.description}
          checked={w.id === child.worldId}
          art={<Figure slug={w.slug} />}
          disabled={busy}
          onClick={() =>
            save({ action: "world", childId: child.id, worldId: w.id }, (s) => {
              if (started) return `Jutri začneva v svetu »${w.name}«.`;
              const today = s.children.find((c) => c.id === child.id)?.today;
              return today?.worldSlug === w.slug
                ? `Današnja pravljica je iz sveta »${w.name}«.`
                : `Izbran je »${w.name}«. Tam nove pravljice še ni, zato je današnja iz sveta »${today?.worldName}«.`;
            })
          }
        />
      )),
    }),
    time: () => ({
      text: "Pravljica je na voljo ves dan, ob tej uri te obvestim.",
      body: (
        <>
          <div className="w-grid">
            {HOURS.map((h) => (
              <button
                key={h}
                type="button"
                className="w-ghost"
                aria-pressed={h === state.time}
                disabled={busy}
                onClick={() => setTime(h)}
              >
                {h}
              </button>
            ))}
          </div>
          <form
            noValidate
            onSubmit={(e) => {
              const v = field(e);
              if (!v) setError("Izberi uro med 18:00 in 21:30.");
              else void setTime(v);
            }}
          >
            <label htmlFor="w-time">Druga ura</label>
            <div className="w-two">
              <input
                className="w-field"
                id="w-time"
                name="v"
                type="time"
                min="18:00"
                max="21:30"
                defaultValue={state.time}
              />
              <button className="w-ghost" disabled={busy}>
                Shrani
              </button>
            </div>
          </form>
        </>
      ),
    }),
    name: () => ({
      text: "Uporabim ga samo za večerni pozdrav. V posnetku ga ni.",
      body: (
        <form
          noValidate
          onSubmit={(e) => {
            const v = field(e);
            void save({ action: "name", childId: child.id, name: v }, () =>
              v ? `Zvečer: »Lahko noč, ${v}!«` : "Ime je odstranjeno.",
            );
          }}
        >
          <input
            className="w-field"
            name="v"
            aria-label="Ime ali vzdevek"
            placeholder="Ime ali vzdevek"
            autoComplete="off"
            maxLength={20}
            defaultValue={child.name ?? ""}
          />
          <button className="w-pill" disabled={busy}>
            Shrani
          </button>
        </form>
      ),
    }),
    add: () => ({
      text: "Dobi svojo pravljico in svoj svet. Ura obvestila je ista.",
      body: (
        <form
          noValidate
          onSubmit={(e) => {
            const v = field(e);
            void run({ action: "addChild", name: v }, () => {
              close();
              onAdded();
              say(v ? `${v} ima zdaj svojo pravljico.` : "Dodano. Vsak otrok ima svojo pravljico.");
            });
          }}
        >
          <input
            className="w-field"
            name="v"
            aria-label="Ime ali vzdevek (neobvezno)"
            placeholder="Ime ali vzdevek (neobvezno)"
            autoComplete="off"
            maxLength={20}
          />
          <button className="w-pill" disabled={busy}>
            Dodaj
          </button>
        </form>
      ),
    }),
    push: () => ({
      text: "Eno na dan, nikoli oglasov.",
      body: (
        <>
          <Option
            title="Obvesti me"
            text="Izveš takoj, ko je pravljica pripravljena"
            checked={pushOn}
            onClick={() => {
              close();
              if (!pushOn) onEnable();
            }}
          />
          <Option
            title="Brez obvestil"
            text="Stran odpreš, ko želiš"
            checked={!pushOn}
            onClick={() => {
              close();
              onDisable();
            }}
          />
          {pushOn ? (
            <>
              <button
                type="button"
                className="w-ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setTesting("Pošiljam …");
                  setTesting(
                    await onTest().catch(
                      () => "Obvestila ni bilo mogoče poslati. Preveri internet in poskusi znova.",
                    ),
                  );
                  setBusy(false);
                }}
              >
                Pošlji poskusno obvestilo
              </button>
              {testing ? (
                <p className="w-test" aria-live="polite">
                  {testing}
                </p>
              ) : null}
            </>
          ) : null}
        </>
      ),
    }),
    pause: () => ({
      text: "Utihnejo samo obvestila. Pravljica te počaka tam, kjer sta ostala.",
      body: (
        <>
          {state.pausedUntil ? (
            <Option
              title="Končaj premor"
              text="Obvestila se vrnejo"
              disabled={busy}
              onClick={() => setPause(0)}
            />
          ) : null}
          <Option title="Samo nocoj" disabled={busy} onClick={() => setPause(1)} />
          <Option title="3 dni" disabled={busy} onClick={() => setPause(3)} />
          <Option title="7 dni" disabled={busy} onClick={() => setPause(7)} />
          <Option title="Do preklica" disabled={busy} onClick={() => setPause(null)} />
        </>
      ),
    }),
    feedback: () => ({
      text: "Povej, kaj ti je všeč in kaj ne. Preberemo prav vsako sporočilo.",
      body: (
        <form
          noValidate
          onSubmit={(e) => {
            const text = field(e);
            if (!text) setError("Napiši vsaj besedo ali dve.");
            else void save({ action: "feedback", text }, () => "Hvala za sporočilo!");
          }}
        >
          <textarea
            className="w-field"
            name="v"
            aria-label="Tvoje sporočilo"
            maxLength={2000}
            rows={4}
          />
          <button className="w-pill" disabled={busy}>
            Pošlji
          </button>
        </form>
      ),
    }),
    help: () => ({
      text: "",
      body: (
        <div className="w-help">
          <h3>Zvok se ne sliši</h3>
          <p>Povečaj glasnost in na iPhonu izklopi tihi način.</p>
          <h3>Nov telefon ali drugi starš</h3>
          <p>
            Odpri svojo povezavo na drugi napravi in nadaljuješ, kjer sta ostala. Kdor jo ima, vidi
            vajine pravljice, zato je ne objavljaj.
          </p>
          <CopyLink link={link} say={say} />
          <h3>Koliko stane?</h3>
          <p>V beti je brezplačno.</p>
          <h3>Piši nam</h3>
          <p>
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
          <p>
            <a href="/zasebnost">Politika zasebnosti</a>
          </p>
        </div>
      ),
    }),
    remove: () => ({
      text: "Ime, napredek, sporočila in obvestila se trajno izbrišejo.",
      body: (
        <>
          <button
            type="button"
            className="w-pill"
            disabled={busy}
            onClick={() => run({ action: "delete" }, onDeleted)}
          >
            Da, izbriši vse
          </button>
          <div className="w-meta">
            <button type="button" className="w-link" onClick={close}>
              Prekliči
            </button>
          </div>
        </>
      ),
    }),
  };
  const { text, body } = content[name]();

  return (
    <dialog
      ref={dialog}
      className="w-sheet"
      aria-labelledby="w-sheet-title"
      onClose={(e) => void closed(e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div>
        <header>
          <h2 id="w-sheet-title">{TITLES[name]}</h2>
          <button type="button" className="w-icon" aria-label="Zapri" onClick={close}>
            <LineIcon name="close" />
          </button>
        </header>
        {text ? <p>{text}</p> : null}
        {body}
        {error ? (
          <p className="w-err" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </dialog>
  );
}
