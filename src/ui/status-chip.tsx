import { EPISODE_STATUS_LABEL, type EpisodeStatus } from "@/modules/episodes/types";

const TONE: Record<EpisodeStatus, string> = {
  draft: "chip",
  in_review: "chip chip-warn",
  approved: "chip chip-pri",
  recording: "chip chip-pri",
  recorded: "chip chip-pri",
  published: "chip chip-ok",
  archived: "chip",
};

export function StatusChip({ status }: { status: EpisodeStatus }) {
  return <span className={TONE[status]}>{EPISODE_STATUS_LABEL[status]}</span>;
}
