"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EPISODE_KIND_LABEL, type EpisodeKind } from "@/modules/episodes/types";
import { setKindAction } from "./actions";

/** Vrsta epizode je do objave spremenljiva; pilot je v svetu samo eden. */
export function EpisodeKindSelect({
  id,
  kind,
  pilotTaken,
}: {
  id: string;
  kind: EpisodeKind;
  pilotTaken: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <label className="lbl" htmlFor="episode-kind">
        Vrsta epizode
      </label>
      <select
        id="episode-kind"
        className="sel"
        style={{ width: 230 }}
        value={kind}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as EpisodeKind;
          start(async () => {
            const r = await setKindAction(id, next);
            setError(r.ok ? null : (r.error ?? "Napaka"));
            router.refresh();
          });
        }}
      >
        {(Object.keys(EPISODE_KIND_LABEL) as EpisodeKind[]).map((k) => (
          <option key={k} value={k} disabled={k === "pilot" && pilotTaken && kind !== "pilot"}>
            {EPISODE_KIND_LABEL[k]}
            {k === "pilot" && pilotTaken && kind !== "pilot" ? " – svet ga že ima" : ""}
          </option>
        ))}
      </select>
      {error ? (
        <div className="err" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
