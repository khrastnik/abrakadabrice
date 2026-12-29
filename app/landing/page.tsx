import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import "@fontsource/baloo-2/800.css";
import "@fontsource/nunito/400.css";
import "../parents.css";
import "./landing.css";
import { getEnv } from "@/config/env";
import { DEFAULT_SETTINGS } from "@/modules/settings/types";
import * as C from "@/modules/whatsapp/copy";
import { whatsappLink } from "@/modules/whatsapp/link";
import { SEED_WORLDS } from "@/modules/worlds/seed-data";
import { landingWorlds, readOnce } from "@/modules/web/service";
import { eveningPush } from "@/modules/web/copy";
import { getSystemCtx } from "@/server/system";
import { Qr } from "@/ui/qr";
import { DeskScene, PhoneScene, STEP_ART, WorldFigure } from "./art";
import { StartLink, StickyStart } from "./start";
import { SleepingTown } from "./town";

/** Druga pot pod glavnim gumbom; dokler WhatsApp ne odgovarja vsem, je samo napovedan. */
const OtherWay = ({ wa }: { wa: boolean }) => (
  <p className={wa ? "lp-web" : "lp-web lp-later"}>
    {wa ? (
      <>
        Brez WhatsAppa? <a href="/app">Poslušaj v brskalniku</a>
      </>
    ) : (
      "V WhatsApp pridemo kmalu."
    )}
  </p>
);

export const dynamic = "force-dynamic";

const TITLE = "Abrakadabrica · Vsak večer nova pravljica za lahko noč";
const description = (wa: boolean) =>
  wa
    ? "Pet minut, posneto z živim glasom. Prispe v WhatsApp, ti samo pritisneš predvajaj."
    : "Pet minut, posneto z živim glasom. Odpreš jo v brskalniku, ti samo pritisneš predvajaj.";

export function generateMetadata(): Metadata {
  const { siteUrl, whatsappOpen } = getEnv();
  const text = description(whatsappOpen);
  return {
    title: TITLE,
    description: text,
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    openGraph: {
      title: TITLE,
      description: text,
      locale: "sl_SI",
      type: "website",
      images: ["/whatsapp-profile.png"],
    },
  };
}

const COLORS = ["#FFD6B8", "#C8F0D9", "#D6DCFF"];

const STATIC_WORLDS = SEED_WORLDS.map((world) => ({ world, available: true }));

async function content() {
  try {
    const repo = readOnce((await getSystemCtx()).repo);
    const [worlds, settings] = await Promise.all([landingWorlds(repo), repo.settings.get()]);
    return { worlds: worlds.length ? worlds : STATIC_WORLDS, time: settings.defaultDeliveryTime };
  } catch {
    /* brez strežniškega ključa: statični seznam */
    return { worlds: STATIC_WORLDS, time: DEFAULT_SETTINGS.defaultDeliveryTime };
  }
}

const Logo = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F6C96B" />
  </svg>
);

const ChatIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path
      d="M4 18.5V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8.5z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
  </svg>
);

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M8 5.2v13.6L19 12z" fill="currentColor" />
  </svg>
);

const WebStart = () => (
  <a className="lp-pill" href="/app">
    <PlayIcon />
    Poslušaj v brskalniku
  </a>
);

/** Naslov, na katerem je stran odprta; QR koda potrebuje celega. */
async function origin() {
  const { siteUrl } = getEnv();
  if (siteUrl) return new URL(siteUrl).origin;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

const EXAMPLE = "Lisička Zvezdana in izgubljena lučka";
const push = eveningPush([{ id: "", name: null, title: EXAMPLE, isRepeat: false }]);

export default async function Landing() {
  const { worlds, time } = await content();
  const { whatsappNumber, whatsappOpen: wa } = getEnv();
  const appUrl = `${await origin()}/app`;
  const href = whatsappLink(whatsappNumber);
  const qr = <Qr value={href} label="QR koda za začetek v WhatsAppu" />;
  const start = { href, qr, title: "Začni s telefonom" };

  return (
    <main className="np lp">
      <div className="lp-hero">
        <DeskScene />
        <header className="lp-wrap lp-top">
          <span className="lp-logo">
            <Logo />
            Abrakadabrica
          </span>
          <nav aria-label="Glavna navigacija">
            <a href="#svetovi">Svetovi</a>
            <a href="#kako">Kako deluje</a>
            <a href="#vprasanja">Vprašanja</a>
          </nav>
        </header>
        <div className="lp-wrap">
          <div className="lp-intro">
            <h1>Vsak večer nova pravljica za lahko noč</h1>
            <p className="lp-lead">
              Pet minut, posneto z živim glasom.{" "}
              {wa ? `Prispe v WhatsApp ob ${time}` : `Vsak večer ob ${time} te čaka nova`}, ti samo
              pritisneš predvajaj.
            </p>
            {wa ? (
              <>
                <div className="lp-phone" data-start>
                  <a className="lp-pill" href={href}>
                    <ChatIcon />
                    Začni v WhatsAppu
                  </a>
                  <p className="lp-note">Pozdrav je že napisan. Samo pošlji ga.</p>
                </div>
                <div className="lp-desk lp-scan">
                  <div className="lp-qr">{qr}</div>
                  <div>
                    <h2>Skeniraj s telefonom</h2>
                    <p>
                      Usmeri kamero telefona v kodo. Odpre se WhatsApp z že napisanim pozdravom,
                      samo pošlji ga.
                    </p>
                    <a href={href} target="_blank" rel="noreferrer">
                      Odpri WhatsApp na tej napravi
                    </a>
                  </div>
                </div>
              </>
            ) : (
              <div className="lp-go" data-start>
                <WebStart />
              </div>
            )}
            <OtherWay wa={wa} />
            {wa ? null : (
              <div className="lp-desk lp-scan lp-scan-app">
                <div className="lp-qr">
                  <Qr value={appUrl} label="QR koda za poslušanje na telefonu" />
                </div>
                <div>
                  <h2>Raje na telefonu?</h2>
                  <p>Usmeri kamero telefona v kodo in pravljica se odpre tam.</p>
                </div>
              </div>
            )}
            <ul className="lp-trust">
              <li>Brezplačno v beti</li>
              <li>{wa ? "Brez aplikacije" : "Brez prijave"}</li>
              <li>Za otroke od 3 do 7 let</li>
            </ul>
          </div>
        </div>
        <PhoneScene />
      </div>

      <section className="lp-wrap lp-band" id="svetovi">
        <h2>Izberi svet, ki ga bo otrok imel rad</h2>
        <p className="lp-sub">
          Vsak svet ima svoje junake, ki se vračajo iz večera v večer. Svet lahko kadarkoli
          zamenjaš.
        </p>
        <div className="lp-worlds">
          {worlds.map(({ world: w, available }, i) => {
            const link = whatsappLink(whatsappNumber, w.name);
            return (
              <article
                key={w.slug}
                className="lp-world"
                style={{ background: COLORS[i % COLORS.length] }}
              >
                <WorldFigure slug={w.slug} />
                <h3>{w.name}</h3>
                <p>{w.description}</p>
                {!available ? (
                  <span className="lp-soon">Kmalu</span>
                ) : wa ? (
                  <StartLink
                    className="lp-pill lp-small"
                    href={link}
                    qr={<Qr value={link} label={`QR koda za svet ${w.name}`} />}
                    title={w.name}
                    label={`Začni v tem svetu: ${w.name}`}
                  >
                    Začni v tem svetu
                  </StartLink>
                ) : (
                  <a
                    className="lp-pill lp-small"
                    href={`/app?world=${encodeURIComponent(w.slug)}`}
                    aria-label={`Začni v tem svetu: ${w.name}`}
                  >
                    Začni v tem svetu
                  </a>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="lp-light" id="kako">
        <div className="lp-wrap lp-band">
          <h2>Tako preprosto je</h2>
          <ol className="lp-steps">
            <li>
              {STEP_ART[0]}
              <div>
                {wa ? (
                  <>
                    <h3>Pošlji pozdrav</h3>
                    <p>
                      <span className="lp-phone">Tapni gumb</span>
                      <span className="lp-desk">Skeniraj kodo</span> in v WhatsAppu pošlji
                      pripravljeno sporočilo. Potrdiš z enim tapom.
                    </p>
                  </>
                ) : (
                  <>
                    <h3>Tapni gumb</h3>
                    <p>Pravljica se odpre v brskalniku. Brez prijave in brez vnosa podatkov.</p>
                  </>
                )}
              </div>
            </li>
            <li>
              {STEP_ART[1]}
              <div>
                <h3>Prva pravljica takoj</h3>
                <p>Ne čakaš do večera. Poslušata jo lahko še danes.</p>
              </div>
            </li>
            <li>
              {STEP_ART[2]}
              <div>
                <h3>Vsak večer nova</h3>
                <p>
                  {wa
                    ? `Ob ${time} pride naslednja zgodba z istimi junaki.`
                    : `Vklopi obvestilo in ob ${time} izveš, da te čaka naslednja zgodba.`}
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section className="lp-wrap lp-band lp-evening">
        <div>
          <h2>Takole izgleda večer</h2>
          <ul className="lp-ticks">
            <li>Pravljica se predvaja v temnem načinu, ki ne sveti v sobi.</li>
            {wa ? (
              <>
                <li>Raje v WhatsAppu? Tapni »{C.BTN.sendAudio.title}«.</li>
                <li>Drug svet ali druga ura je en tap stran.</li>
                <li>Ustaviš kadarkoli z besedo STOP.</li>
              </>
            ) : (
              <>
                <li>Tap na obvestilo odpre današnjo pravljico.</li>
                <li>Drug svet ali drugo uro izbereš v nastavitvah.</li>
                <li>Obvestila ustaviš, kadarkoli želiš.</li>
              </>
            )}
          </ul>
        </div>
        <div
          className="lp-device"
          role="group"
          aria-label={wa ? "Primer večernega sporočila v WhatsAppu" : "Primer večernega obvestila"}
        >
          <div className="lp-device-top">
            <Logo />
            <b>Abrakadabrica</b>
          </div>
          <div className="lp-chat">
            <span className="lp-chat-time">danes ob {time}</span>
            {wa ? (
              <>
                <div className="lp-msg">
                  {C.evening(null, EXAMPLE)}
                  <small>{C.FOOTER_EVENING}</small>
                </div>
                <div className="lp-reply">{C.EVENING_URL_LABEL}</div>
                <div className="lp-reply">{C.BTN.sendAudio.title}</div>
                <div className="lp-reply">{C.BTN.otherTheme.title}</div>
              </>
            ) : (
              <div className="lp-msg">
                <b>{push.title}</b>
                <br />
                {push.body}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="lp-light">
        <div className="lp-wrap lp-band">
          <h2>Za mirno glavo</h2>
          <div className="lp-care">
            <div>
              <h3>Posnamemo jih sami</h3>
              <p>Vsako pravljico preberemo, uredimo in posnamemo z umirjenim glasom.</p>
            </div>
            <div>
              <h3>Skoraj nič podatkov</h3>
              <p>
                {wa
                  ? "Samo tvoja številka (v brskalniku niti ta) in po želji ime otroka za večerni pozdrav."
                  : "Ne vprašamo te za številko ali e-pošto. Ime otroka dodaš samo, če želiš."}{" "}
                <Link href="/zasebnost">Več o zasebnosti</Link>
              </p>
            </div>
            <div>
              <h3>Brez zaslona za otroka</h3>
              <p>Predvajalnik je temen in ne sveti v sobi. Otrok samo posluša.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-wrap lp-band" id="vprasanja">
        <h2>Vprašanja staršev</h2>
        <div className="lp-faq">
          <details open>
            <summary>Koliko stane?</summary>
            <p>V beti je brezplačno. Pozneje 4,99 € na mesec, ki jih lahko kadarkoli prekličeš.</p>
          </details>
          <details>
            <summary>
              {wa ? "Nimam WhatsAppa ali ga ne želim uporabljati." : "Kaj pa v WhatsAppu?"}
            </summary>
            <p>
              {wa ? (
                <>
                  Pravljice lahko <a href="/app">poslušaš v brskalniku</a>. Vklopiš obvestila in
                  vsak večer izveš, da te čaka nova.
                </>
              ) : (
                "Pripravljamo ga. Do takrat poslušaš v brskalniku in vklopiš obvestila, da vsak večer izveš za novo pravljico."
              )}
            </p>
          </details>
          <details>
            <summary>Lahko zamenjam svet ali uro?</summary>
            <p>
              {wa
                ? "Da. »Druga tema« je v vsakem večernem sporočilu, uro spremeniš v MENIju."
                : "Da, oboje spremeniš v nastavitvah. Uro izbereš, ko vklopiš obvestila."}
            </p>
          </details>
          <details>
            <summary>Imam več otrok.</summary>
            <p>
              {wa ? "V MENIju" : "V nastavitvah"} dodaš do tri otroke, vsak ima svoj svet in svoje
              ime v pozdravu.
            </p>
          </details>
          <details>
            <summary>Kako ustavim?</summary>
            <p>
              {wa
                ? "Napiši STOP in sporočila se takoj ustavijo. Za nekaj dni premora napiši PAVZA."
                : "V nastavitvah izklopiš obvestila, izbereš premor ali izbrišeš vse podatke."}
            </p>
          </details>
        </div>
      </section>

      <section className="lp-final">
        <div className="lp-wrap lp-band">
          <div data-start>
            <h2>Nocoj je lahko prvi večer</h2>
            {wa ? (
              <StartLink {...start} className="lp-pill">
                <ChatIcon />
                Začni v WhatsAppu
              </StartLink>
            ) : (
              <WebStart />
            )}
            <OtherWay wa={wa} />
          </div>
        </div>
        {/* Tudi tu je gumb na dnu telefona skrit, da ne pokrije mesta. */}
        <div data-start>
          <SleepingTown />
        </div>
      </section>

      <footer className="lp-ground" data-start>
        <div className="lp-wrap lp-foot">
          <span>© 2026 Abrakadabrica</span>
          <Link href="/zasebnost">Zasebnost</Link>
        </div>
      </footer>

      <StickyStart href={wa ? href : "/app"}>
        {wa ? <ChatIcon /> : <PlayIcon />}
        {wa ? "Začni v WhatsAppu" : "Poslušaj v brskalniku"}
      </StickyStart>
    </main>
  );
}
