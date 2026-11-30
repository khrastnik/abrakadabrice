import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { stockByWorld, STOCK_WARNING } from "@/modules/episodes/library";
import { EPISODE_STATUS_LABEL, type EpisodeStatus } from "@/modules/episodes/types";
import { PageHead } from "@/ui/page-head";
import { StatusChip } from "@/ui/status-chip";

const FILTERS: { key: string; label: string; statuses: EpisodeStatus[] }[] = [
  { key: "vse", label: "Vse", statuses: [] },
  { key: "osnutki", label: "Osnutki in pregled", statuses: ["draft", "in_review"] },
  { key: "snemanje", label: "Za snemanje", statuses: ["approved", "recording", "recorded"] },
  { key: "objavljene", label: "Objavljene", statuses: ["published"] },
  { key: "umaknjene", label: "Umaknjene", statuses: ["archived"] },
];

export default async function Pravljice({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; svet?: string }>;
}) {
  const { filter = "vse", svet } = await searchParams;
  const ctx = await getAdminCtx();
  const [all, worlds, stock] = await Promise.all([
    ctx.repo.episodes.list(svet ? { worldId: svet } : {}),
    ctx.repo.worlds.list(),
    stockByWorld(ctx.repo),
  ]);
  const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
  const eps = f.statuses.length ? all.filter((e) => f.statuses.includes(e.status)) : all;
  const toRecord = all.filter((e) =>
    ["approved", "recording", "recorded"].includes(e.status),
  ).length;
  const worldName = (id: string) => worlds.find((w) => w.id === id)?.name ?? "";
  const qs = (p: Record<string, string | undefined>) =>
    "?" +
    new URLSearchParams(
      Object.entries({ filter, svet, ...p }).filter(([, v]) => v) as [string, string][],
    );

  return (
    <>
      <PageHead title="Pravljice" sub={`Knjižnica epizod · za snemanje: ${toRecord}`}>
        <Link className="btnp" href="/admin/ustvari">
          Ustvari pravljico
        </Link>
      </PageHead>
      <div className="row" style={{ marginBottom: 12 }}>
        {stock.map((s) => (
          <Link
            key={s.world.id}
            href={qs({ svet: svet === s.world.id ? undefined : s.world.id })}
            className={svet === s.world.id ? "chip chip-pri" : "chip"}
            style={{ textDecoration: "none" }}
          >
            {s.world.name} · zaloga {s.stock}
            {s.stock < STOCK_WARNING ? " ⚠" : ""}
          </Link>
        ))}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={qs({ filter: x.key })}
            className={x.key === f.key ? "btnp" : "btn"}
            style={{ height: 30 }}
          >
            {x.label}
          </Link>
        ))}
      </div>
      <div className="card">
        <table className="tbl">
          <thead>
            <tr>
              <th>#</th>
              <th>Naslov</th>
              <th>Svet</th>
              <th>Stanje</th>
              <th>Pripovedovalec</th>
              <th>Trajanje</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {eps.length === 0 ? (
              <tr>
                <td colSpan={7} className="hint">
                  Ni epizod v tem pogledu.
                </td>
              </tr>
            ) : null}
            {eps.map((e) => (
              <tr key={e.id}>
                <td>{e.number ?? (e.kind === "special" ? "posebna" : "—")}</td>
                <td>
                  <Link href={`/admin/pravljice/${e.id}`}>{e.title || "Brez naslova"}</Link>
                </td>
                <td>{worldName(e.worldId)}</td>
                <td>
                  <StatusChip status={e.status} />
                </td>
                <td>{e.narrator ?? "—"}</td>
                <td>
                  {e.durationS
                    ? `${Math.floor(e.durationS / 60)}:${String(Math.round(e.durationS % 60)).padStart(2, "0")}`
                    : "—"}
                </td>
                <td>
                  {["approved", "recording", "recorded"].includes(e.status) ? (
                    <Link className="btn" href={`/admin/studio/${e.id}`} style={{ height: 28 }}>
                      Studio
                    </Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">Stanja: {Object.values(EPISODE_STATUS_LABEL).join(" → ")}</p>
    </>
  );
}
