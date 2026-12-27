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
  /** Verzija besedila, ki je bila na zaslonu (starejši zapisi je nimajo). */
  version?: number;
  /** Zavržen poskus: naloži se kot dodaten posnetek, ne kot izbrani. */
  extra?: boolean;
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

export type UploadResult =
  | { ok: true; take: { id: string } }
  /** `retry`: začasna napaka (omrežje, strežnik), ki jo je smiselno ponoviti samodejno. */
  | { ok: false; retry: boolean; error: string };

export async function uploadTake(t: PendingTake): Promise<UploadResult> {
  const fd = new FormData();
  fd.append("audio", t.blob, `${t.sectionKey}.mp3`);
  fd.append("sectionKey", t.sectionKey);
  fd.append("durationS", String(t.durationS));
  if (t.extra) fd.append("extra", "1");
  for (const k of ["peakDb", "noiseDb", "speechDb", "snrDb", "version"] as const) {
    const v = t[k];
    if (v != null && Number.isFinite(v)) fd.append(k, String(v));
  }
  try {
    const res = await fetch(`/api/admin/episodes/${t.episodeId}/takes`, {
      method: "POST",
      body: fd,
      signal: AbortSignal.timeout(90_000),
    });
    if (res.status === 401 || res.redirected) {
      return { ok: false, retry: false, error: "Prijava je potekla. Prijavi se v novem zavihku." };
    }
    const json = (await res.json().catch(() => ({}))) as { take?: { id: string }; error?: string };
    if (res.ok && json.take) return { ok: true, take: json.take };
    const retry = res.status >= 500 || res.status === 429;
    return {
      ok: false,
      retry,
      error: retry ? "Strežnik ni sprejel posnetka." : `${json.error ?? "Nalaganje ni uspelo"}.`,
    };
  } catch {
    return { ok: false, retry: true, error: "Ni povezave, posnetek še ni naložen." };
  }
}
