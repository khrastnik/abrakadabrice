import { hello } from "@/modules/web/copy";
import { Crescent, LineIcon } from "./art";
import { copyLink, isInApp, isIos } from "./device";

const Back = ({ onBack }: { onBack: () => void }) => (
  <header className="w-top w-back">
    <button type="button" className="w-icon" aria-label="Nazaj" onClick={onBack}>
      <LineIcon name="back" />
    </button>
  </header>
);

/** Povabilo k obvestilom: en razlog in slika, kako bo videti. */
export function AskView({
  time,
  name,
  again,
  waitsToday,
  busy,
  onEnable,
  onTime,
  onLater,
}: {
  time: string;
  name: string | null;
  again: boolean;
  waitsToday: boolean;
  busy: boolean;
  onEnable: () => void;
  onTime: () => void;
  onLater: () => void;
}) {
  return (
    <div className="w-ask">
      <div className="w-peek" aria-hidden="true">
        <div className="w-phone">
          <div className="display">{time}</div>
        </div>
        <div className="w-note">
          <i>
            <Crescent size={28} />
          </i>
          <span>
            <b>{hello(name)}</b>
            <br />
            Nova pravljica te že čaka.
          </span>
        </div>
      </div>
      <h1>
        {again
          ? "Naj te vseeno obvestim o pravljici?"
          : waitsToday
            ? "Nova pravljica te že čaka"
            : "Jutri te čaka nova pravljica"}
      </h1>
      <p className="w-lead">
        {again
          ? "Brez obvestila jo zvečer hitro pozabiš."
          : "Vklopi obvestila, da izveš, ko je pripravljena."}{" "}
        Eno na dan, ob {time}, nikoli oglasov.
      </p>
      <button type="button" className="w-pill" onClick={onEnable} disabled={busy}>
        {busy ? "Vklapljam …" : "Vklopi obvestila"}
      </button>
      <div className="w-meta">
        <button type="button" className="w-link" onClick={onTime}>
          Druga ura
        </button>
        <button type="button" className="w-link" onClick={onLater}>
          Ne zdaj
        </button>
      </div>
    </div>
  );
}

const IosIconSteps = () => (
  <>
    <li>
      <span>
        Tapni <b>Deli</b> v vrstici brskalnika
      </span>
      <LineIcon name="share" />
    </li>
    <li>
      <span>
        Izberi <b>Dodaj na začetni zaslon</b> in potrdi
      </span>
      <LineIcon name="add" />
    </li>
  </>
);

/** Namestitev iz nastavitev, kjer brskalnik svojega okna ne ponudi. */
export function InstallView({
  link,
  say,
  onBack,
}: {
  link: string;
  say: (t: string) => void;
  onBack: () => void;
}) {
  const browser = isIos() ? "Safariju" : "Chromu";
  return (
    <div className="w-plain">
      <Back onBack={onBack} />
      <h1>Namesti aplikacijo</h1>
      {isInApp() ? (
        <>
          <p className="w-lead">
            Stran je odprta znotraj druge aplikacije. Kopiraj svojo povezavo, jo odpri v {browser}{" "}
            in tam v nastavitvah izberi Namesti aplikacijo.
          </p>
          <CopyLink link={link} say={say} />
        </>
      ) : (
        <>
          <p className="w-lead">
            Abrakadabrica dobi svojo ikono na začetnem zaslonu in se odpre brez vrstic brskalnika.
          </p>
          <ol className="w-steps">
            {isIos() ? (
              <IosIconSteps />
            ) : (
              <>
                <li>
                  <span>Odpri meni brskalnika</span>
                </li>
                <li>
                  <span>
                    Izberi <b>Namesti aplikacijo</b> ali <b>Dodaj na začetni zaslon</b> in potrdi
                  </span>
                  <LineIcon name="add" />
                </li>
              </>
            )}
            <li>
              <span>
                Odpri <b>Abrakadabrico</b> z nove ikone
              </span>
              <Crescent size={26} />
            </li>
          </ol>
          <p className="w-fine">
            Če te možnosti ne najdeš, je aplikacija morda že nameščena ali pa je brskalnik ne
            podpira. Takrat odpri svojo povezavo v {browser}.
          </p>
          <CopyLink link={link} say={say} />
        </>
      )}
    </div>
  );
}

/** iPhone pošilja spletna obvestila samo aplikaciji z začetnega zaslona (iOS 16.4 ali novejši). */
export function IphoneView({ onBack, onLater }: { onBack: () => void; onLater: () => void }) {
  return (
    <div className="w-plain">
      <Back onBack={onBack} />
      <h1>Še trije koraki do obvestil</h1>
      <p className="w-lead">
        iPhone pošilja obvestila samo stranem z začetnega zaslona. Dodaš jo enkrat, brez App Stora.
      </p>
      <ol className="w-steps">
        <IosIconSteps />
        <li>
          <span>
            Odpri <b>Abrakadabrico</b> z nove ikone in vklopi obvestila
          </span>
          <Crescent size={26} />
        </li>
      </ol>
      <p className="w-fine">Ikona te prepozna in nadaljuje tam, kjer sta z otrokom ostala.</p>
      <div className="w-meta">
        <button type="button" className="w-link" onClick={onLater}>
          Ne zdaj
        </button>
      </div>
    </div>
  );
}

export function BlockedView({ onBack, onCheck }: { onBack: () => void; onCheck: () => void }) {
  const steps = isIos()
    ? [
        "Odpri Nastavitve telefona",
        "Izberi Obvestila in nato Abrakadabrica",
        "Vklopi Dovoli obvestila in se vrni sem",
      ]
    : [
        "Tapni ikono levo od naslova strani",
        "Odpri Dovoljenja in nato Obvestila",
        "Izberi Dovoli in se vrni sem",
      ];
  return (
    <div className="w-plain">
      <Back onBack={onBack} />
      <h1>Obvestila so blokirana</h1>
      <p className="w-lead">
        Naprava jih zdaj ne pusti skozi, zato te ne morem obvestiti o novi pravljici. Vklopiš jih
        tako:
      </p>
      <ol className="w-steps">
        {steps.map((s) => (
          <li key={s}>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {isIos() ? null : (
        <p className="w-fine">
          Če jih tam ni, odpri Nastavitve telefona, nato Aplikacije, svoj brskalnik in Obvestila.
        </p>
      )}
      <button type="button" className="w-pill" onClick={onCheck}>
        Preveri znova
      </button>
    </div>
  );
}

/** Dovoljenje je, telefon pa se s potisno storitvijo ne poveže. Oznaka pomaga pri iskanju vzroka. */
export function FailedView({
  code,
  busy,
  onBack,
  onRetry,
}: {
  code: string;
  busy: boolean;
  onBack: () => void;
  onRetry: () => void;
}) {
  return (
    <div className="w-plain">
      <Back onBack={onBack} />
      <h1>Telefon obvestil še ni vklopil</h1>
      <p className="w-lead">Poskusili smo trikrat. Preveri tole in poskusi znova:</p>
      <ol className="w-steps">
        {(isIos()
          ? ["Povezava z internetom deluje", "Abrakadabrica je odprta z ikone na začetnem zaslonu"]
          : [
              "Povezava z internetom deluje, VPN je izklopljen",
              "Stran ni odprta v zavihku brez beleženja zgodovine",
              "Brskalnik ima v nastavitvah telefona dovoljena obvestila",
            ]
        ).map((s) => (
          <li key={s}>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="w-pill" onClick={onRetry} disabled={busy}>
        {busy ? "Vklapljam …" : "Poskusi znova"}
      </button>
      <p className="w-fine">Oznaka napake: {code}</p>
    </div>
  );
}

export function CopyLink({ link, say }: { link: string; say: (t: string) => void }) {
  return (
    <button
      type="button"
      className="w-ghost"
      onClick={() => void copyLink(new URL(link, window.location.origin).href, say)}
    >
      Kopiraj osebno povezavo
    </button>
  );
}

export function UnsupportedView({
  link,
  say,
  onBack,
}: {
  link: string;
  say: (t: string) => void;
  onBack: () => void;
}) {
  return (
    <div className="w-plain">
      <Back onBack={onBack} />
      <h1>Ta brskalnik ne pošilja obvestil</h1>
      <p className="w-lead">
        {isIos() && isInApp()
          ? "Odprt je znotraj druge aplikacije. Kopiraj svojo povezavo, jo odpri v Safariju in tam vklopi obvestila."
          : isIos()
            ? "Posodobi iPhone na iOS 16.4 ali novejši, nato poskusi znova."
            : "Odpri svojo povezavo v Chromu ali Firefoxu in tam vklopi obvestila. Vajine pravljice gredo s teboj."}
      </p>
      <p className="w-lead">Do takrat te pravljica vsak večer čaka na tej strani.</p>
      <CopyLink link={link} say={say} />
    </div>
  );
}
