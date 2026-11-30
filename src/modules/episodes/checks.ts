import {
  TEASER_MAX,
  TITLE_MAX,
  WPM,
  type CheckIssue,
  type CheckerResult,
  type Section,
} from "./types";

export const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

const ENGLISH = [
  "ok",
  "okay",
  "okej",
  "sorry",
  "cool",
  "wow",
  "hello",
  "bye",
  "baby",
  "happy",
  "yes",
  "game",
  "level",
  "nice",
  "please",
];
const BANNED = [
  "smrt",
  "umrl",
  "umrla",
  "umre",
  "kri",
  "krvav",
  "ubil",
  "ubiti",
  "pištola",
  "nož",
  "orožje",
  "bolezen",
  "bolnišnica",
  "pošast",
];

const wordsOf = (t: string): string[] => t.toLowerCase().match(/[\p{L}]+/gu) ?? [];

/** Deterministični pregledi (PRD: cevovod, korak 4). Ne blokirajo, odloča človek. */
export function runDeterministicChecks(input: {
  title: string;
  teaser: string;
  sections: Section[];
  targetSeconds: number;
}): CheckerResult["deterministic"] {
  const issues: CheckIssue[] = [];
  const words = input.sections.reduce((n, s) => n + countWords(s.text), 0);
  const target = Math.round((input.targetSeconds / 60) * WPM);
  if (words < target * 0.7 || words > target * 1.3) {
    issues.push({
      code: "dolzina",
      message: `Besedilo ima ${words} besed, cilj je približno ${target} (±30 %).`,
    });
  }
  if (input.title.trim().length === 0 || input.title.length > TITLE_MAX) {
    issues.push({ code: "naslov", message: `Naslov mora imeti 1–${TITLE_MAX} znakov.` });
  }
  if (input.teaser.length > TEASER_MAX || /\?/.test(input.teaser) || /\n/.test(input.teaser)) {
    issues.push({
      code: "napoved",
      message: `Napoved: en stavek, največ ${TEASER_MAX} znakov, brez vprašanja.`,
    });
  }
  for (const s of input.sections) {
    if (!s.text.trim())
      issues.push({ code: "prazno", message: "Odsek je prazen.", sectionKey: s.key });
    if (/\d/.test(s.text)) {
      issues.push({ code: "stevke", message: "Števila zapiši z besedami.", sectionKey: s.key });
    }
    if (/[%&@#$/\\*_<>{}[\]]/.test(s.text)) {
      issues.push({
        code: "znaki",
        message: "Brez znakov (%, &, …), ker se slabo berejo.",
        sectionKey: s.key,
      });
    }
    const w = wordsOf(s.text);
    const en = ENGLISH.filter((x) => w.includes(x));
    if (en.length) {
      issues.push({
        code: "anglescina",
        message: `Angleške besede: ${en.join(", ")}.`,
        sectionKey: s.key,
      });
    }
    const bad = BANNED.filter((x) => w.includes(x));
    if (bad.length) {
      issues.push({
        code: "prepovedano",
        message: `Prepovedane besede: ${bad.join(", ")}.`,
        sectionKey: s.key,
      });
    }
  }
  return {
    passed: issues.length === 0,
    issues,
    words,
    estSeconds: Math.round((words / WPM) * 60),
  };
}
