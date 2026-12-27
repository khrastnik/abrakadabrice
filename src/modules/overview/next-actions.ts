import { STOCK_ONBOARDING, type WorldStock } from "../episodes/library";

/** En korak na Pregledu: kaj je treba narediti zdaj, z enim gumbom. */
export type NextAction = {
  key: string;
  tone: "warn" | "do" | "info" | "ok";
  text: string;
  href?: string;
  cta?: string;
};

export type OverviewInput = {
  stock: WorldStock[];
  activeFamilies: number;
  /** Simuliran WhatsApp je odprt za vse številke (prazen seznam testnih številk). */
  simOpen?: boolean;
  tonight: {
    total: number;
    pending: number;
    sent: number;
    failed: number;
    nextTime: string | null;
  };
};

/** Slovenska množina: 1 pravljica, 2 pravljici, 3–4 pravljice, 5+ pravljic. */
export function plural(n: number, forms: [string, string, string, string]): string {
  const m = n % 100;
  const f = m === 1 ? forms[0] : m === 2 ? forms[1] : m === 3 || m === 4 ? forms[2] : forms[3];
  return `${n} ${f}`;
}

/**
 * Seznam naslednjih korakov po prioriteti: najprej težave pri dostavi, nato vsebinska pot
 * (objava → pregled → snemanje), nato zaloga, nazadnje stanje dostave.
 */
export function nextActions(i: OverviewInput): NextAction[] {
  const sum = (k: keyof WorldStock["byStatus"]) =>
    i.stock.reduce((n, s) => n + (s.byStatus[k] ?? 0), 0);
  const out: NextAction[] = [];

  if (i.tonight.failed > 0) {
    out.push({
      key: "failed",
      tone: "warn",
      text: `${plural(i.tonight.failed, ["dostava ni uspela", "dostavi nista uspeli", "dostave niso uspele", "dostav ni uspelo"])} nocoj.`,
      href: "/admin/dostava",
      cta: "Preveri",
    });
  }
  const recorded = sum("recorded");
  if (recorded) {
    out.push({
      key: "publish",
      tone: "do",
      text: `${plural(recorded, ["posneta pravljica čaka", "posneti pravljici čakata", "posnete pravljice čakajo", "posnetih pravljic čaka"])} objavo.`,
      href: "/admin/studio",
      cta: "Objavi",
    });
  }
  const review = sum("in_review") + sum("draft");
  if (review) {
    out.push({
      key: "review",
      tone: "do",
      text: `${plural(review, ["osnutek čaka", "osnutka čakata", "osnutki čakajo", "osnutkov čaka"])} tvoj pregled.`,
      href: "/admin/pravljice?filter=osnutki",
      cta: "Preglej",
    });
  }
  const toRecord = sum("approved") + sum("recording");
  if (toRecord) {
    out.push({
      key: "record",
      tone: "do",
      text: `${plural(toRecord, ["pravljica čaka", "pravljici čakata", "pravljice čakajo", "pravljic čaka"])} snemanje.`,
      href: "/admin/studio",
      cta: "Snemaj",
    });
  }
  for (const s of i.stock.filter((s) => s.published === 0)) {
    out.push({
      key: `empty:${s.world.id}`,
      tone: "warn",
      text: `»${s.world.name}« nima objavljenih pravljic – družine v tem svetu jih dobijo iz drugega sveta.`,
      href: `/admin/ustvari?svet=${s.world.id}`,
      cta: "Ustvari",
    });
  }
  const low = i.stock.filter((s) => s.published > 0 && s.published < STOCK_ONBOARDING);
  if (low.length) {
    out.push({
      key: "low",
      tone: "info",
      text: `Do bete (${STOCK_ONBOARDING} na svet) manjka: ${low
        .map((s) => `${s.world.name} ${s.published}/${STOCK_ONBOARDING}`)
        .join(", ")}.`,
      href: `/admin/ustvari?svet=${low.sort((a, b) => a.published - b.published)[0].world.id}`,
      cta: "Ustvari",
    });
  }
  if (i.simOpen) {
    out.push({
      key: "sim-open",
      tone: "warn",
      text: "Simulacija WhatsAppa je odprta za vse številke. Vpiši testne številke.",
      href: "/admin/nastavitve",
      cta: "Nastavitve",
    });
  }
  const actionable = out.length > 0;

  if (i.activeFamilies === 0) {
    out.push({
      key: "no-families",
      tone: "info",
      text: "Še ni naročenih družin. Preizkusi naročilo v simuliranem klepetu.",
      href: "/chat",
      cta: "Odpri simulacijo",
    });
  } else {
    const t = i.tonight;
    out.push({
      key: "tonight",
      tone: "info",
      text: t.total
        ? `Nocoj ${plural(t.total, ["pravljica", "pravljici", "pravljice", "pravljic"])} · poslanih ${t.sent}${t.nextTime ? ` · naslednja ob ${t.nextTime}` : ""}. Pošilja samodejno.`
        : `${plural(i.activeFamilies, ["aktivna družina", "aktivni družini", "aktivne družine", "aktivnih družin"])}. Nocojšnje pravljice se dodelijo ob 15:30.`,
      href: "/admin/dostava",
      cta: "Dostava",
    });
  }
  if (!actionable) {
    out.push({
      key: "all-good",
      tone: "ok",
      text: "Vse je pripravljeno. Naslednji korak je nova pravljica.",
      href: "/admin/ustvari",
      cta: "Ustvari pravljico",
    });
  }
  return out;
}
