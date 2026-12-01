export const SECTION_DEFS = [
  { key: "uvod", label: "Uvod" },
  { key: "tezava", label: "Težava" },
  { key: "poskusi", label: "Poskusi" },
  { key: "resitev", label: "Rešitev" },
  { key: "umiritev", label: "Umiritev" },
  { key: "ritual", label: "Ritual za lahko noč" },
] as const;

export type SectionKey = (typeof SECTION_DEFS)[number]["key"];
export const SECTION_KEYS = SECTION_DEFS.map((s) => s.key) as SectionKey[];

export type Section = { key: SectionKey; label: string; text: string };

export type EpisodeKind = "pilot" | "regular" | "special";
export type EpisodeStatus =
  "draft" | "in_review" | "approved" | "recording" | "recorded" | "published" | "archived";
export type VersionSource = "ai" | "manual" | "ai_comments" | "regenerate";

export const EPISODE_STATUS_LABEL: Record<EpisodeStatus, string> = {
  draft: "osnutek",
  in_review: "v pregledu",
  approved: "za snemanje",
  recording: "snemanje",
  recorded: "posneto",
  published: "objavljeno",
  archived: "umaknjeno",
};

export const EPISODE_KIND_LABEL: Record<EpisodeKind, string> = {
  pilot: "pilot (epizoda 1)",
  regular: "navadna epizoda",
  special: "posebna epizoda (rezerva)",
};

export type CheckIssue = { code: string; message: string; sectionKey?: SectionKey };

export type CheckerResult = {
  deterministic: { passed: boolean; issues: CheckIssue[]; words: number; estSeconds: number };
  ai?: {
    scores: Record<string, number>;
    gates: Record<string, boolean>;
    notes: string[];
  };
};

export type Episode = {
  id: string;
  worldId: string;
  number: number | null;
  kind: EpisodeKind;
  title: string;
  teaser: string;
  status: EpisodeStatus;
  currentVersionId: string | null;
  approvedVersion: number | null;
  narrator: string | null;
  durationS: number | null;
  audioPath: string | null;
  summary: string | null;
  publishedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EpisodeInput = {
  episodeId: string;
  keywords: string[];
  outline: string;
  dictationTranscript: string | null;
  aiNote: string | null;
  targetSeconds: number;
};

export type EpisodeVersion = {
  id: string;
  episodeId: string;
  version: number;
  title: string;
  teaser: string;
  sections: Section[];
  source: VersionSource;
  instruction: string | null;
  checkerResult: CheckerResult | null;
  promptVersion: string | null;
  createdBy: string | null;
  createdAt: string;
};

export type CommentKind = "text" | "voice";
export type EpisodeComment = {
  id: string;
  episodeId: string;
  version: number;
  sectionKey: SectionKey;
  quote: string | null;
  kind: CommentKind;
  text: string | null;
  audioPath: string | null;
  transcript: string | null;
  status: "open" | "resolved";
  resolvedInVersion: number | null;
  authorId: string | null;
  createdAt: string;
};

export type RecordingTake = {
  id: string;
  episodeId: string;
  version: number;
  sectionKey: SectionKey;
  takeNo: number;
  audioPath: string;
  durationS: number;
  peakDb: number | null;
  noiseDb: number | null;
  speechDb: number | null;
  snrDb: number | null;
  isCurrent: boolean;
  isStale: boolean;
  createdAt: string;
};

export const WPM = 110;
export const TITLE_MAX = 40;
export const TEASER_MAX = 120;
