import { getAdminCtx } from "@/server/context";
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
  const worlds = (await ctx.repo.worlds.list()).filter((w) => w.status !== "archived");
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
        }))}
        initialWorldId={initial}
      />
    </>
  );
}
