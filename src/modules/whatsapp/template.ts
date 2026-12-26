import * as C from "./copy";

/** Ime večerne predloge pri Meti (PRD: Dnevno sporočilo s pravljico). */
export const EVENING_TEMPLATE = "abrakadabrica_pravljica_v1";
export const TEMPLATE_LANGUAGE = "sl";

/**
 * Definicija večerne predloge za oddajo v odobritev (POST /{waba}/message_templates).
 * Besedilo nastane iz iste funkcije kot sporočilo, zato se ne moreta razlikovati.
 */
export function eveningTemplateDefinition(siteUrl: string) {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    name: EVENING_TEMPLATE,
    language: TEMPLATE_LANGUAGE,
    category: "UTILITY",
    components: [
      {
        type: "BODY",
        text: C.evening("{{1}}", "{{2}}", "{{3}}"),
        example: {
          body_text: [
            [
              "Zala",
              "Lisička Zvezdana in izgubljena lučka",
              "Zvezdana opazi, da je kresnička Mila pozabila, kako se sveti.",
            ],
          ],
        },
      },
      { type: "FOOTER", text: C.FOOTER_EVENING },
      {
        type: "BUTTONS",
        buttons: [
          {
            type: "URL",
            text: C.EVENING_URL_LABEL,
            url: `${base}/p/{{1}}`,
            example: [`${base}/p/primer`],
          },
          { type: "QUICK_REPLY", text: C.BTN.sendAudio.title },
          { type: "QUICK_REPLY", text: C.BTN.otherTheme.title },
        ],
      },
    ],
  };
}
