import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminCtx } from "@/server/context";
import { summarize, STOCK_WARNING } from "@/modules/episodes/library";
import { PageHead } from "@/ui/page-head";
import { WorldForm } from "./world-form";

export default async function WorldPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const world = await ctx.repo.worlds.get(id);
  if (!world) notFound();
  const stock = summarize(world, await ctx.repo.episodes.list({ worldId: id }));
  const coverUrl = world.coverPath
    ? await ctx.storage.signedUrl("covers", world.coverPath, 3600)
    : null;
  return (
    <>
      <PageHead
        title={world.name}
        sub={`${stock.published} objavljenih · zaloga ${stock.stock}${stock.stock < STOCK_WARNING ? " (pod 7)" : ""}`}
      >
        <Link className="btn" href="/admin/svetovi">
          Vsi svetovi
        </Link>
        <Link className="btnp" href={`/admin/ustvari?svet=${world.id}`}>
          Ustvari pravljico za ta svet
        </Link>
      </PageHead>
      <WorldForm world={world} coverUrl={coverUrl} />
    </>
  );
}
