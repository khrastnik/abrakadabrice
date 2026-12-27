import type { Episode, EpisodeVersion, RecordingTake } from "./types";

/**
 * Posnetek velja, dokler je besedilo njegovega odseka enako kot v ciljni verziji. Popravek enega
 * odseka zato ne razveljavi posnetkov drugih (DECISIONS #40).
 */
export function withValidity<T extends Pick<RecordingTake, "version" | "sectionKey" | "isStale">>(
  takes: T[],
  versions: Pick<EpisodeVersion, "version" | "sections">[],
  targetVersion: number | null,
): T[] {
  const text = (version: number | null, key: string) =>
    versions
      .find((v) => v.version === version)
      ?.sections.find((s) => s.key === key)
      ?.text.trim();
  return takes.map((t) => {
    const recorded = text(t.version, t.sectionKey);
    return {
      ...t,
      isStale: recorded === undefined || recorded !== text(targetVersion, t.sectionKey),
    };
  });
}

/** Pilot (številka 1) je v svetu samo eden: že objavljen ali še v pripravi pri drugi epizodi. */
export function pilotState(worldEpisodes: Episode[], selfId: string | null = null) {
  const others = worldEpisodes.filter((e) => e.id !== selfId);
  const published = others.some((e) => e.number === 1);
  return {
    published,
    taken: published || others.some((e) => e.kind === "pilot" && e.status !== "archived"),
  };
}
