import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { PageHead } from "@/ui/page-head";
import { maskPhone } from "@/modules/families/phone";
import { PARENT_STATUS_LABEL } from "@/modules/families/types";
import { localDate } from "@/modules/families/time";

export const dynamic = "force-dynamic";

export default async function Druzine({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const ctx = await getAdminCtx();
  const parents = (await ctx.families.parents.list()).filter(
    (p) => !q || (p.phoneE164 ?? "").endsWith(q.replace(/\D/g, "")),
  );
  const rows = await Promise.all(
    parents.map(async (p) => {
      const children = await ctx.families.children.list(p.id);
      const stories = await ctx.families.stories.list({ parentId: p.id });
      const listened = stories
        .filter((s) => s.status === "listened")
        .sort((a, b) => b.scheduledFor.localeCompare(a.scheduledFor))[0];
      return {
        p,
        children: children.length,
        sent: stories.filter((s) => s.status !== "assigned").length,
        listened,
      };
    }),
  );
  return (
    <>
      <PageHead title="Družine" sub={`${parents.length} družin · iskanje po zadnjih števkah`}>
        <form>
          <input
            name="q"
            className="in"
            placeholder="zadnje 4 števke"
            defaultValue={q}
            style={{ width: 160 }}
          />
        </form>
        <a className="btn" href="/landing" target="_blank" rel="noreferrer">
          Odpri spletno stran
        </a>
      </PageHead>
      <div className="card">
        <table className="tbl">
          <thead>
            <tr>
              <th>Številka</th>
              <th>Status</th>
              <th>Otroci</th>
              <th>Pravljic</th>
              <th>Zadnje poslušanje</th>
              <th>Začetek</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="hint">
                  Še ni družin. Za preizkus se prijavi na /chat s svojo številko.
                </td>
              </tr>
            ) : null}
            {rows.map(({ p, children, sent, listened }) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/druzine/${p.id}`}>{maskPhone(p.phoneE164)}</Link>
                </td>
                <td>
                  <span
                    className={
                      p.status === "stopped"
                        ? "chip chip-err"
                        : p.status === "onboarding"
                          ? "chip chip-warn"
                          : "chip chip-ok"
                    }
                  >
                    {PARENT_STATUS_LABEL[p.status]}
                  </span>
                </td>
                <td>{children}</td>
                <td>{sent}</td>
                <td>{listened ? listened.deliveryDate : "—"}</td>
                <td>{localDate(new Date(p.createdAt))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
