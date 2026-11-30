export type WorldStatus = "draft" | "onboarding" | "archived";

export type Character = { name: string; kind: string; trait: string };

export type WorldInput = {
  slug: string;
  name: string;
  description: string;
  status: WorldStatus;
  setting: string;
  hero: { name: string; kind: string; trait: string; flaw?: string };
  characters: Character[];
  places: string[];
  ritual: string;
  aiRules: string;
  forbidden: string[];
  narrators: string[];
};

export type World = WorldInput & {
  id: string;
  coverPath: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export const WORLD_LIMITS = { name: 24, description: 72 } as const;

export const WORLD_STATUS_LABEL: Record<WorldStatus, string> = {
  draft: "v pripravi",
  onboarding: "v onboardingu",
  archived: "arhiviran",
};
