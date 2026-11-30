import { notFound, redirect } from "next/navigation";
import { getAdminCtx } from "@/server/context";
import { getEpisodeBundle } from "@/modules/episodes/service";
import { PublishView } from "./publish-view";

export const dynamic = "force-dynamic";

export default async function ObjavaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const bundle = await getEpisodeBundle(ctx.repo, id);
  if (!bundle) notFound();
  const { episode } = bundle;
  if (!["approved", "recording", "recorded"].includes(episode.status))
    redirect(`/admin/pravljice/${id}`);
  const approved = bundle.versions.find((v) => v.version === episode.approvedVersion);
  if (!approved) redirect(`/admin/pravljice/${id}`);
  const [settings, world] = await Promise.all([
    ctx.repo.settings.get(),
    ctx.repo.worlds.get(episode.worldId),
  ]);
  const narrators = [...new Set([...(world?.narrators ?? []), ...settings.narrators])];
  const takes = await Promise.all(
    bundle.takes
      .filter((t) => t.version === approved.version)
      .map(async (t) => ({ ...t, url: await ctx.storage.signedUrl("takes", t.audioPath, 3600) })),
  );
  return (
    <PublishView
      episode={{ id: episode.id, title: episode.title, kind: episode.kind }}
      worldName={world?.name ?? ""}
      sections={approved.sections.map((s) => ({ key: s.key, label: s.label }))}
      takes={takes}
      narrators={narrators}
    />
  );
}
