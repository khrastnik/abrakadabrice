import { notFound, redirect } from "next/navigation";
import { getAdminCtx } from "@/server/context";
import { getEpisodeBundle } from "@/modules/episodes/service";
import { pilotState, withValidity } from "@/modules/episodes/takes";
import { PublishView } from "./publish-view";

export const dynamic = "force-dynamic";

export default async function ObjavaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const bundle = await getEpisodeBundle(ctx.repo, id);
  if (!bundle) notFound();
  const { episode } = bundle;
  if (!["approved", "recording", "recorded", "published"].includes(episode.status))
    redirect(`/admin/pravljice/${id}`);
  const approved = bundle.versions.find((v) => v.version === episode.approvedVersion);
  if (!approved) redirect(`/admin/pravljice/${id}`);
  const [settings, world, worldEpisodes] = await Promise.all([
    ctx.repo.settings.get(),
    ctx.repo.worlds.get(episode.worldId),
    ctx.repo.episodes.list({ worldId: episode.worldId }),
  ]);
  const narrators = [...new Set([...(world?.narrators ?? []), ...settings.narrators])];
  const takes = await Promise.all(
    withValidity(bundle.takes, bundle.versions, approved.version).map(async (t) => ({
      ...t,
      url: await ctx.storage.signedUrl("takes", t.audioPath, 3600),
    })),
  );
  return (
    <PublishView
      episode={{ id: episode.id, title: episode.title, kind: episode.kind }}
      pilot={pilotState(worldEpisodes, episode.id)}
      worldName={world?.name ?? ""}
      sections={approved.sections.map((s) => ({ key: s.key, label: s.label }))}
      takes={takes}
      narrators={
        episode.narrator && !narrators.includes(episode.narrator)
          ? [...narrators, episode.narrator]
          : narrators
      }
      published={episode.status === "published"}
      narrator={episode.narrator ?? null}
    />
  );
}
