import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminCtx } from "@/server/context";
import { getEpisodeBundle, MAX_AI_COST_PER_DRAFT_EUR } from "@/modules/episodes/service";
import { EPISODE_KIND_LABEL, EPISODE_STATUS_LABEL } from "@/modules/episodes/types";
import { PageHead } from "@/ui/page-head";
import { StatusChip } from "@/ui/status-chip";
import { Review } from "./review";
import { ArchiveButton } from "./archive-button";

export const maxDuration = 120;

export default async function EpisodePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const bundle = await getEpisodeBundle(ctx.repo, id);
  if (!bundle) notFound();
  const world = await ctx.repo.worlds.get(bundle.episode.worldId);
  const audio: Record<string, string> = {};
  for (const c of bundle.comments) {
    if (c.audioPath) audio[c.id] = await ctx.storage.signedUrl("takes", c.audioPath, 3600);
  }
  const publishedUrl = bundle.episode.audioPath
    ? await ctx.storage.signedUrl("episode-audio", bundle.episode.audioPath, 3600)
    : null;
  const ep = bundle.episode;
  const locked = ["approved", "recording", "recorded"].includes(ep.status);
  return (
    <>
      <PageHead
        title={ep.title || "Brez naslova"}
        sub={`${world?.name ?? ""} · ${EPISODE_KIND_LABEL[ep.kind]}${ep.number ? ` · epizoda ${ep.number}` : ""}${ep.narrator ? ` · pripoveduje ${ep.narrator}` : ""}${ep.durationS ? ` · ${Math.floor(ep.durationS / 60)}:${String(Math.round(ep.durationS % 60)).padStart(2, "0")}` : ""}`}
      >
        <StatusChip status={ep.status} />
        <Link className="btn" href="/admin/pravljice">
          Vse pravljice
        </Link>
        {ep.status !== "archived" ? (
          <ArchiveButton id={ep.id} published={ep.status === "published"} />
        ) : null}
        {locked ? (
          <Link className="btnp" href={`/admin/studio/${ep.id}`}>
            Odpri studio
          </Link>
        ) : null}
      </PageHead>
      {bundle.aiCostEur > MAX_AI_COST_PER_DRAFT_EUR ? (
        <div
          className="card card-pad"
          style={{ background: "var(--adm-err-soft)", marginBottom: 12 }}
        >
          Strošek AI za ta osnutek je {bundle.aiCostEur.toFixed(3)} € in presega prag{" "}
          {MAX_AI_COST_PER_DRAFT_EUR} € (STOP pogoj).
        </div>
      ) : null}
      {publishedUrl ? (
        <div className="card card-pad" style={{ marginBottom: 12 }}>
          <div className="lbl">Objavljen posnetek · {EPISODE_STATUS_LABEL[ep.status]}</div>
          <audio controls src={publishedUrl} preload="none" style={{ width: "100%" }} />
        </div>
      ) : null}
      <Review
        key={bundle.current?.id ?? "none"}
        bundle={bundle}
        world={world}
        commentAudio={audio}
      />
    </>
  );
}
