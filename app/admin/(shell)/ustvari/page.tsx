import { getAdminCtx } from "@/server/context";
import { pilotState } from "@/modules/episodes/takes";
import { PageHead } from "@/ui/page-head";
import { CreateForm } from "./create-form";

export const maxDuration = 120;

export default async function Ustvari({
  searchParams,
}: {
  searchParams: Promise<{ svet?: string }>;
}) {
  const { svet } = await searchParams;
  const ctx = await getAdminCtx();
  const [allWorlds, episodes] = await Promise.all([
    ctx.repo.worlds.list(),
    ctx.repo.episodes.list(),
  ]);
  const worlds = allWorlds.filter((w) => w.status !== "archived");
  const initial = worlds.find((w) => w.id === svet)?.id ?? worlds[0]?.id ?? "";
  return (
    <>
      <PageHead title="Ustvari pravljico" sub="Zamisel → AI osnutek → pregled → studio" />
      <CreateForm
        worlds={worlds.map((w) => ({
          id: w.id,
          name: w.name,
          characters: w.characters,
          places: w.places,
          pilotTaken: pilotState(episodes.filter((e) => e.worldId === w.id)).taken,
        }))}
        initialWorldId={initial}
      />
    </>
  );
}
