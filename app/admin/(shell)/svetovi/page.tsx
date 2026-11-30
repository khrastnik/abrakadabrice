import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { stockByWorld, STOCK_WARNING } from "@/modules/episodes/library";
import { WORLD_STATUS_LABEL } from "@/modules/worlds/types";
import { PageHead } from "@/ui/page-head";

export default async function Svetovi() {
  const ctx = await getAdminCtx();
  const stock = await stockByWorld(ctx.repo);
  return (
    <>
      <PageHead title="Svetovi" sub="Knjižnica epizod po svetovih" />
      <div
        style={{
          display: "grid",
          gap: 12,
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
        }}
      >
        {stock.map((s) => (
          <Link
            key={s.world.id}
            href={`/admin/svetovi/${s.world.id}`}
            className="card card-pad"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{s.world.name}</strong>
              <span className={s.world.status === "onboarding" ? "chip chip-ok" : "chip"}>
                {WORLD_STATUS_LABEL[s.world.status]}
              </span>
            </div>
            <div className="hint">{s.world.description}</div>
            <div className="hint" style={{ marginTop: 8 }}>
              {s.published} objavljenih · zaloga {s.stock}{" "}
              {s.stock < STOCK_WARNING ? (
                <span className="chip chip-warn">pod {STOCK_WARNING}</span>
              ) : null}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
