"use client";

import { del, entries, set } from "idb-keyval";

/**
 * Vsak končan odsek se takoj shrani v IndexedDB in šele po uspešnem nalaganju izbriše,
 * zato zaprt zavihek ali izpad omrežja ne izgubi posnetka (PRD: Studio, Tehnika).
 */
export type PendingTake = {
  episodeId: string;
  sectionKey: string;
  durationS: number;
  peakDb: number | null;
  noiseDb?: number | null;
  speechDb?: number | null;
  snrDb?: number | null;
  blob: Blob;
  createdAt: number;
};

const PREFIX = "abk-take:";

export async function savePending(t: PendingTake): Promise<string> {
  const key = `${PREFIX}${t.episodeId}:${t.sectionKey}:${t.createdAt}`;
  await set(key, t);
  return key;
}

export async function removePending(key: string) {
  await del(key);
}

export async function listPending(episodeId: string): Promise<[string, PendingTake][]> {
  const all = (await entries()) as [IDBValidKey, PendingTake][];
  return all
    .filter(([k]) => typeof k === "string" && k.startsWith(`${PREFIX}${episodeId}:`))
    .map(([k, v]) => [k as string, v] as [string, PendingTake])
    .sort((a, b) => a[1].createdAt - b[1].createdAt);
}

export async function uploadTake(
  t: PendingTake,
): Promise<{ id: string; noiseDb: number | null; snrDb: number | null } | null> {
  const fd = new FormData();
  fd.append("audio", t.blob, `${t.sectionKey}.mp3`);
  fd.append("sectionKey", t.sectionKey);
  fd.append("durationS", String(t.durationS));
  for (const k of ["peakDb", "noiseDb", "speechDb", "snrDb"] as const) {
    const v = t[k];
    if (v != null && Number.isFinite(v)) fd.append(k, String(v));
  }
  const res = await fetch(`/api/admin/episodes/${t.episodeId}/takes`, { method: "POST", body: fd });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    take: { id: string; noiseDb: number | null; snrDb: number | null };
  };
  return json.take;
}
