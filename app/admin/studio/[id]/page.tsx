import { notFound, redirect } from "next/navigation";
import { getAdminCtx } from "@/server/context";
import { getEpisodeBundle } from "@/modules/episodes/service";
import { withValidity } from "@/modules/episodes/takes";
import { SECTION_KEYS, type SectionKey } from "@/modules/episodes/types";
import { Studio } from "./studio";

export const dynamic = "force-dynamic";

export default async function StudioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ odsek?: string }>;
}) {
  const { id } = await params;
  const { odsek } = await searchParams;
  const ctx = await getAdminCtx();
  const bundle = await getEpisodeBundle(ctx.repo, id);
  if (!bundle) notFound();
  const { episode } = bundle;
  if (episode.status === "published" || episode.status === "archived")
    redirect(`/admin/pravljice/${id}`);
  const approved = bundle.versions.find((v) => v.version === episode.approvedVersion);
  if (!approved || !["approved", "recording", "recorded"].includes(episode.status)) {
    redirect(`/admin/pravljice/${id}`);
  }
  const settings = await ctx.repo.settings.get();
  const startKey = SECTION_KEYS.includes(odsek as SectionKey) ? (odsek as SectionKey) : null;
  const takes = await Promise.all(
    withValidity(bundle.takes, bundle.versions, approved.version).map(async (t) => ({
      id: t.id,
      sectionKey: t.sectionKey,
      isCurrent: t.isCurrent,
      isStale: t.isStale,
      url: await ctx.storage.signedUrl("takes", t.audioPath, 12 * 3600),
    })),
  );
  return (
    <Studio
      episode={{ id: episode.id, title: episode.title, version: approved.version }}
      sections={approved.sections}
      takes={takes}
      wpm={settings.teleprompterWpm}
      startKey={startKey}
    />
  );
}
