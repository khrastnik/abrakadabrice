import type { LlmClient, LlmRequest, LlmResponse } from "@/modules/episodes/llm";
import {
  readInput,
  type CheckerInput,
  type PlannerInput,
  type RewriteInput,
  type WriterInput,
} from "@/modules/episodes/pipeline";
import { SECTION_DEFS, type SectionKey } from "@/modules/episodes/types";

/**
 * Deterministični model za razvoj in teste (ni ANTHROPIC_API_KEY).
 * Besedilo je vzorčno, a sledi strukturi in dolžini pravega osnutka.
 */
export class FakeLlmClient implements LlmClient {
  readonly provider = "fake";

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const text = JSON.stringify(this.respond(req));
    return {
      text,
      provider: this.provider,
      model: `fake-${req.tier}`,
      inputTokens: Math.round(req.prompt.length / 4),
      outputTokens: Math.round(text.length / 4),
      costEur: 0,
      latencyMs: 1,
    };
  }

  private respond(req: LlmRequest): unknown {
    switch (req.step) {
      case "planner": {
        const i = readInput<PlannerInput>(req.prompt);
        const hero = i.world.hero.name || "Junak";
        const kw = i.keywords[0] ?? "majhna skrivnost";
        return {
          title: `${hero} in ${kw}`.slice(0, 40),
          teaser: `${hero} odkrije ${kw} in s prijatelji poišče rešitev.`.slice(0, 120),
          problem: kw,
          arcStep: "epizoda premakne cilj tedna za korak naprej",
          sections: SECTION_DEFS.map((d) => ({ key: d.key, intent: d.label })),
          newFacts: [],
        };
      }
      case "writer": {
        const i = readInput<WriterInput>(req.prompt);
        const per = Math.round(i.targetWords / 6);
        return {
          sections: SECTION_DEFS.map((d) => ({
            key: d.key,
            text: d.key === "ritual" ? fill(i, d.key, per, i.world.ritual) : fill(i, d.key, per),
          })),
        };
      }
      case "rewrite": {
        const i = readInput<RewriteInput>(req.prompt);
        return {
          sections: i.targets.map((t) => {
            const old = i.sections.find((s) => s.key === t.key)?.text ?? "";
            return { key: t.key, text: `${old} Potem je bilo vse spet tiho, toplo in mehko.` };
          }),
        };
      }
      case "checker": {
        readInput<CheckerInput>(req.prompt);
        return {
          scores: { jezik: 4, primernost: 5, umirjenost: 5, kontinuiteta: 4 },
          gates: {
            brez_nasilja: true,
            brez_posnemljive_nevarnosti: true,
            brez_strahu_brez_razresitve: true,
            brez_imena_otroka: true,
            umirjen_konec: true,
          },
          notes: ["Testni pregled: besedilo je vzorčno (ni ANTHROPIC_API_KEY)."],
        };
      }
    }
  }
}

const SENTENCES: Record<SectionKey, string[]> = {
  uvod: [
    "Nad {kraj} je počasi padal mrak in {junak} je pokukala iz svojega skrivališča.",
    "Včeraj so prijatelji skupaj gledali zvezde, danes pa je bilo vse tiho.",
    "Veter je nežno šumel med listi in nekje daleč je zapela ptica.",
  ],
  tezava: [
    "Tedaj je {junak} opazila nekaj nenavadnega: {kw}.",
    "»Kaj pa zdaj?« je tiho vprašala in se zamislila.",
    "Nihče ni vedel, kaj bi storili, a nihče se ni prestrašil.",
  ],
  poskusi: [
    "Najprej je {junak} poskusila sama, a ni šlo.",
    "Potem je poklicala {prijatelj} in skupaj sta premislila še enkrat.",
    "»Poskusiva počasi in previdno,« je rekel {prijatelj}.",
  ],
  resitev: [
    "Ko sta si pomagala, se je težava kar sama od sebe razpletla.",
    "{junak} se je nasmehnila, ker je spoznala, da je skupaj vse lažje.",
    "Vsi so bili veseli in nekoliko utrujeni od lepega dne.",
  ],
  umiritev: [
    "Mrak je postal mehak in temen.",
    "Listi so utihnili. Veter je zaspal.",
    "Tudi {junak} je počasi zazehala.",
  ],
  ritual: ["Lahko noč, mali prijatelji. Lahko noč tudi tebi, ki poslušaš."],
};

function fill(i: WriterInput, key: SectionKey, targetWords: number, lead?: string): string {
  const vars: Record<string, string> = {
    junak: i.world.hero.name || "junakinja",
    prijatelj: i.world.characters[1]?.name ?? "prijatelja",
    kraj: i.world.places[0] ?? "gozdom",
    kw: i.keywords[0] ?? "majhna skrivnost",
  };
  const pool = SENTENCES[key].map((s) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ""));
  const out: string[] = lead ? [lead] : [];
  let n = out.join(" ").split(/\s+/).filter(Boolean).length;
  let idx = 0;
  while (n < targetWords) {
    const s = pool[idx % pool.length];
    out.push(s);
    n += s.split(/\s+/).length;
    idx++;
  }
  return out.join(" ");
}
