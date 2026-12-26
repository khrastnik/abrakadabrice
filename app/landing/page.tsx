import type { Metadata } from "next";
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import "../parents.css";
import { SEED_WORLDS } from "@/modules/worlds/seed-data";
import { getSystemCtx } from "@/server/system";
import { SignupForm } from "./signup";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Abrakadabrica · Vsak večer nova pravljica za lahko noč",
  description: "Pet minut, posneto z živim glasom. Prispe v WhatsApp, ti samo pritisneš predvajaj.",
};

const COLORS = ["#FFD6A5", "#C8F0D8", "#D9D3FF"];

async function worlds() {
  try {
    const ctx = await getSystemCtx();
    const list = (await ctx.repo.worlds.list()).filter((w) => w.status === "onboarding");
    if (list.length)
      return list.map((w) => ({ slug: w.slug, name: w.name, description: w.description }));
  } catch {
    /* brez strežniškega ključa: statični seznam */
  }
  return SEED_WORLDS.map((w) => ({ slug: w.slug, name: w.name, description: w.description }));
}

export default async function Landing() {
  const list = await worlds();
  return (
    <main className="np">
      <div className="landing">
        <nav className="landing-nav">
          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
              <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F6C96B" />
            </svg>
            Abrakadabrica
          </span>
        </nav>

        <SignupForm worlds={list} colors={COLORS} />

        <h2>Tako preprosto je</h2>
        <div className="steps">
          <div className="step">
            <b>1. Vpiši številko</b>Odpre se pogovor z Abrakadabrico. Potrdiš z enim tapom.
          </div>
          <div className="step">
            <b>2. Prva pravljica takoj</b>Ne čakaš do večera. Poslušata jo lahko še danes.
          </div>
          <div className="step">
            <b>3. Vsak večer nova</b>Ob 19:30 pride naslednja zgodba z istimi junaki.
          </div>
        </div>

        <h2>Za mirno glavo</h2>
        <div className="steps">
          <div className="step">
            <b>Posnamemo jih sami</b>Vsako pravljico preberemo, uredimo in posnamemo z umirjenim
            glasom.
          </div>
          <div className="step">
            <b>Skoraj nič podatkov</b>Samo tvoja številka in po želji ime otroka za večerni pozdrav.
          </div>
          <div className="step">
            <b>Brez zaslona za otroka</b>Predvajalnik je temen in ne sveti v sobi. Otrok samo
            posluša.
          </div>
        </div>

        <h2>Vprašanja staršev</h2>
        <div className="faq">
          <details>
            <summary>Koliko stane?</summary>
            <p>V beti je brezplačno. Pozneje 4,99 € na mesec, ki jih lahko kadarkoli prekličeš.</p>
          </details>
          <details>
            <summary>Lahko zamenjam svet ali uro?</summary>
            <p>Da, z enim tapom na »Druga tema« ali »Druga ura« v vsakem večernem sporočilu.</p>
          </details>
          <details>
            <summary>Imam več otrok.</summary>
            <p>V MENIju dodaš do tri otroke, vsak ima svoj svet in svoje ime v pozdravu.</p>
          </details>
          <details>
            <summary>Kako ustavim?</summary>
            <p>Napiši STOP in sporočila se takoj ustavijo.</p>
          </details>
        </div>
        <footer>
          Abrakadabrica ·{" "}
          <a href="/zasebnost" style={{ color: "inherit" }}>
            Zasebnost
          </a>{" "}
          ·{" "}
          <a href="/terms" style={{ color: "inherit" }}>
            Pogoji
          </a>
        </footer>
      </div>
    </main>
  );
}
