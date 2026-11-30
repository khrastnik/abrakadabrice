import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { stockByWorld, STOCK_ONBOARDING, STOCK_WARNING } from "@/modules/episodes/library";
import { PageHead } from "@/ui/page-head";

export default async function Pregled() {
  const ctx = await getAdminCtx();
  const stock = await stockByWorld(ctx.repo);
  const total = (k: "in_review" | "approved" | "recording" | "recorded") =>
    stock.reduce((n, s) => n + (s.byStatus[k] ?? 0), 0);
  return (
    <>
      <PageHead title="Pregled" sub="Vsebina pred beto: 3 svetovi × 14 objavljenih epizod">
        <Link className="btnp" href="/admin/ustvari">
          Ustvari pravljico
        </Link>
      </PageHead>
      {ctx.env.missing.length ? (
        <div
          className="card card-pad"
          style={{ marginBottom: 16, background: "var(--adm-warn-soft)" }}
        >
          <strong>Testni adapterji:</strong> manjka{" "}
          {ctx.env.missing.filter((k) => !k.startsWith("NEXT_PUBLIC")).join(", ")}. Osnutki in
          prepisi so vzorčni, dokler ključev ne dodaš.
        </div>
      ) : null}
      <div className="row" style={{ marginBottom: 16 }}>
        {[
          ["V pregledu", total("in_review")],
          ["Za snemanje", total("approved") + total("recording")],
          ["Posneto, čaka objavo", total("recorded")],
        ].map(([label, n]) => (
          <div key={label} className="card card-pad" style={{ minWidth: 180 }}>
            <div className="lbl">{label}</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{n}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <table className="tbl">
          <thead>
            <tr>
              <th>Svet</th>
              <th>Objavljene</th>
              <th>Zaloga</th>
              <th>Posebne</th>
              <th>Stanje</th>
            </tr>
          </thead>
          <tbody>
            {stock.map((s) => (
              <tr key={s.world.id}>
                <td>
                  <Link href={`/admin/svetovi/${s.world.id}`}>{s.world.name}</Link>
                </td>
                <td>{s.published}</td>
                <td>
                  {s.stock}{" "}
                  {s.stock < STOCK_WARNING ? (
                    <span className="chip chip-warn">pod {STOCK_WARNING}</span>
                  ) : null}
                </td>
                <td>{s.specials} / 3</td>
                <td>
                  {s.published >= STOCK_ONBOARDING ? (
                    <span className="chip chip-ok">pripravljen za beto</span>
                  ) : (
                    <span className="chip">
                      {s.published} / {STOCK_ONBOARDING}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
