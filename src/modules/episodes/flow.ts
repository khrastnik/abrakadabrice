import type { EpisodeStatus } from "./types";

/** Pot pravljice v adminu, kot jo vidi lastnik: 5 korakov, vsak z enim jasnim dejanjem. */
export const EPISODE_STEPS = ["Osnutek", "Pregled", "Snemanje", "Objava", "V knjižnici"] as const;

const STEP_OF: Record<EpisodeStatus, number> = {
  draft: 1,
  in_review: 1,
  approved: 2,
  recording: 2,
  recorded: 3,
  published: 4,
  archived: -1,
};

export type StepState = "done" | "current" | "todo";

/** Stanje vsakega koraka; umaknjena pravljica nima poti (null). */
export function episodeSteps(status: EpisodeStatus): { label: string; state: StepState }[] | null {
  const at = STEP_OF[status];
  if (at < 0) return null;
  return EPISODE_STEPS.map((label, i) => ({
    label,
    state: i < at ? "done" : i === at ? "current" : "todo",
  }));
}

/** En stavek: kaj je naslednji korak in kateri gumb ga naredi. */
export function nextStepText(status: EpisodeStatus, worldName: string): string {
  switch (status) {
    case "draft":
    case "in_review":
      return "Preberi besedilo, popravi ali komentiraj odseke. Ko je dobro, klikni »Odobri za snemanje«.";
    case "approved":
      return "Odobreno. Naslednji korak: posnemi pravljico v Studiu.";
    case "recording":
      return "Snemanje je začeto. Nadaljuj v Studiu, kjer si ostal.";
    case "recorded":
      return "Posneto. V Studiu poslušaj posnetek in klikni »Objavi v knjižnico«.";
    case "published":
      return `V knjižnici. Družine v svetu »${worldName}« jo dobijo po vrsti, samodejno ob svoji uri.`;
    case "archived":
      return "Umaknjeno iz knjižnice. Družine je ne dobivajo več.";
  }
}
