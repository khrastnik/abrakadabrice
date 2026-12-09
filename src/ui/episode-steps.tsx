import Link from "next/link";
import { episodeSteps, nextStepText } from "@/modules/episodes/flow";
import type { EpisodeStatus } from "@/modules/episodes/types";

/** Koraki poti pravljice in en stavek, kaj je naslednje (z gumbom, kadar je drugje). */
export function EpisodeSteps({
  id,
  status,
  worldName,
}: {
  id: string;
  status: EpisodeStatus;
  worldName: string;
}) {
  const steps = episodeSteps(status);
  const studio = ["approved", "recording", "recorded"].includes(status);
  return (
    <>
      {steps ? (
        <ol className="steps" aria-label="Pot pravljice">
          {steps.map((s, i) => (
            <li
              key={s.label}
              className="step"
              data-state={s.state}
              aria-current={s.state === "current" ? "step" : undefined}
            >
              <span className="step-n">{s.state === "done" ? "✓" : i + 1}</span>
              {s.label}
            </li>
          ))}
        </ol>
      ) : null}
      <div
        className="next-step"
        role="status"
        style={{ display: "flex", gap: 12, alignItems: "center" }}
      >
        <span style={{ flex: 1 }}>
          <strong>Naslednji korak: </strong>
          {nextStepText(status, worldName)}
        </span>
        {studio ? (
          <Link className="btnp" href={`/admin/studio/${id}`} style={{ height: 32 }}>
            {status === "recorded" ? "Objavi v Studiu" : "Odpri studio"}
          </Link>
        ) : null}
      </div>
    </>
  );
}
