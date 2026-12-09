import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { stockByWorld, STOCK_ONBOARDING, STOCK_WARNING } from "@/modules/episodes/library";
import { nextActions } from "@/modules/overview/next-actions";
import { isDelivering } from "@/modules/families/engine";
import { localDate, localTime } from "@/modules/families/time";
import { PageHead } from "@/ui/page-head";

export const dynamic = "force-dynamic";

export default async function Pregled() {
  const ctx = await getAdminCtx();
  const today = localDate(new Date());
  const [stock, parents, stories, settings] = await Promise.all([
    stockByWorld(ctx.repo),
    ctx.families.parents.list(),
    ctx.families.stories.list({ date: today }),
    ctx.repo.settings.get(),
  ]);
  const pending = stories
    .filter((s) => s.status === "assigned")
    .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  const sent = stories.filter((s) => ["sent", "delivered", "listened"].includes(s.status));
  const actions = nextActions({
    stock,
    activeFamilies: parents.filter(isDelivering).length,
    simOpen: ctx.env.backend !== "memory" && !(settings.simAllowedPhones ?? []).length,
    tonight: {
      total: stories.length,
      pending: pending.length,
      sent: sent.length,
      failed: stories.filter((s) => s.status === "failed").length,
      nextTime: pending[0] ? localTime(new Date(pending[0].scheduledFor)) : null,
    },
  });
  const total = (k: "in_review" | "approved" | "recording" | "recorded") =>
    stock.reduce((n, s) => n + (s.byStatus[k] ?? 0), 0);
  return (
    <>
      <PageHead title="Pregled" sub="Pot pravljice: ustvari → preglej → posnemi → objavi → dostava">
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

      <section className="card" style={{ marginBottom: 16 }} aria-labelledby="kaj-zdaj">
        <div className="card-pad" style={{ paddingBottom: 4 }}>
          <h2 id="kaj-zdaj" className="lbl" style={{ margin: 0 }}>
            Kaj zdaj
          </h2>
        </div>
        <ul className="next-list">
          {actions.map((a) => (
            <li key={a.key} className="next-item" data-tone={a.tone}>
              <span className="next-dot" aria-hidden />
              <span className="next-text">{a.text}</span>
              {a.href ? (
                <Link
                  className={a.tone === "do" || a.tone === "ok" ? "btnp" : "btn"}
                  href={a.href}
                  style={{ height: 32 }}
                >
                  {a.cta}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <div className="row" style={{ marginBottom: 16 }}>
        {(
          [
            ["V pregledu", total("in_review"), "/admin/pravljice?filter=osnutki"],
            ["Za snemanje", total("approved") + total("recording"), "/admin/studio"],
            ["Posneto, čaka objavo", total("recorded"), "/admin/studio"],
            ["Aktivne družine", parents.filter(isDelivering).length, "/admin/druzine"],
          ] as const
        ).map(([label, n, href]) => (
          <Link
            key={label}
            href={href}
            className="card card-pad"
            style={{ minWidth: 170, color: "inherit", textDecoration: "none" }}
          >
            <div className="lbl">{label}</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{n}</div>
          </Link>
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
              <th />
            </tr>
          </thead>
          <tbody>
            {stock.map((s) => (
              <tr key={s.world.id}>
                <td>
                  <Link href={`/admin/pravljice?svet=${s.world.id}`}>{s.world.name}</Link>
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
                <td style={{ textAlign: "right" }}>
                  <Link
                    className="btn"
                    href={`/admin/ustvari?svet=${s.world.id}`}
                    style={{ height: 28 }}
                  >
                    + Pravljica
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
