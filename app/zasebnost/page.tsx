import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/baloo-2/700.css";
import "../parents.css";

export const metadata: Metadata = {
  title: "Zasebnost · Abrakadabrica",
  description: "Katere podatke hrani Abrakadabrica, zakaj in kako jih izbrišeš.",
};

const EMAIL = "klemen.hrastnik@gmail.com";

export default function Zasebnost() {
  return (
    <main className="np">
      <article className="landing legal">
        <Link href="/landing">Abrakadabrica</Link>
        <h1>Politika zasebnosti</h1>
        <p>Velja od 26. decembra 2026.</p>

        <h2>Kdo upravlja podatke</h2>
        <p>
          Upravljavec je Klemen Hrastnik, Slovenija. Za vsa vprašanja o podatkih piši na{" "}
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
        </p>

        <h2>Katere podatke hranimo</h2>
        <ul>
          <li>tvojo telefonsko številko WhatsApp,</li>
          <li>ime ali vzdevek otroka, samo če ga dodaš,</li>
          <li>izbrani svet, uro dostave in premore,</li>
          <li>sporočila, ki jih izmenjaš z Abrakadabrico, in stanje njihove dostave,</li>
          <li>kdaj je bila pravljica odprta in koliko je bilo poslušane, ter tvojo oceno,</li>
          <li>zapis privolitve in njenega preklica.</li>
        </ul>
        <p>
          Starosti, fotografij in naslova ne zbiramo. Slik in glasovnih sporočil, ki jih pošlješ, ne
          shranimo.
        </p>

        <h2>Zakaj in na kakšni podlagi</h2>
        <p>
          Podatke uporabljamo za pošiljanje pravljic, za nastavitve, ki jih izbereš, in za
          izboljšanje pravljic. Podlaga je tvoja privolitev, ki jo daš v prvem pogovoru in jo lahko
          kadarkoli prekličeš z besedo STOP. Podatkov ne prodajamo in jih ne uporabljamo za
          oglaševanje.
        </p>

        <h2>Kdo podatke obdeluje za nas</h2>
        <ul>
          <li>Meta (WhatsApp): prenos sporočil,</li>
          <li>Supabase: baza podatkov, shranjena na Irskem,</li>
          <li>Vercel: gostovanje strani in predvajalnika.</li>
        </ul>
        <p>
          Ti ponudniki lahko nekatere podatke obdelujejo tudi zunaj Evropske unije, pod pogoji, ki
          jih za to določa Splošna uredba o varstvu podatkov (GDPR).
        </p>

        <h2>Koliko časa jih hranimo in kako jih izbrišeš</h2>
        <p>
          Podatke hranimo, dokler jih ne izbrišeš. V WhatsAppu napiši IZBRIŠI in potrdi, ali pa nam
          piši na e-naslov zgoraj. Izbrišemo številko, otroke, nastavitve, pogovor in podatke o
          poslušanju. Ohranimo samo zapis privolitve in preklica, brez berljive telefonske številke,
          da lahko dokažemo, da smo tvojo odločitev upoštevali.
        </p>
        <p>STOP ustavi pošiljanje, podatkov pa ne izbriše.</p>

        <h2>Tvoje pravice</h2>
        <p>
          Zahtevaš lahko vpogled, popravek, izbris, omejitev obdelave in prenos svojih podatkov ter
          podatkov svojega otroka. Če meniš, da jih ne obdelujemo pravilno, se lahko pritožiš pri{" "}
          <a href="https://www.ip-rs.si">Informacijskem pooblaščencu</a>.
        </p>
      </article>
    </main>
  );
}
