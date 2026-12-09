import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { PageHead } from "@/ui/page-head";
import { localDate, localTime } from "@/modules/families/time";
import { maskPhone } from "@/modules/families/phone";
import { DeliveryButtons } from "./buttons";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  assigned: "dodeljena",
  sent: "poslana",
  delivered: "dostavljena",
  listened: "poslušana",
  failed: "neuspela",
  skipped: "preskočena",
  cancelled: "preklicana",
};

export default async function Dostava() {
  const ctx = await getAdminCtx();
  const today = localDate(new Date());
  const stories = await ctx.families.stories.list({ date: today });
  const rows = await Promise.all(
    stories.map(async (s) => {
      const [parent, child, episode] = await Promise.all([
        ctx.families.parents.get(s.parentId),
        ctx.families.children.get(s.childId),
        ctx.repo.episodes.get(s.episodeId),
      ]);
      return { s, parent, child, episode };
    }),
  );
  const count = (st: string) => stories.filter((s) => s.status === st).length;
  return (
    <>
      <PageHead title="Dostava" sub={`Nocoj (${today}) · čas v Ljubljani`} />
      <DeliveryButtons />
      <div className="row" style={{ marginBottom: 16 }}>
        {[
          ["Načrtovano", stories.length],
          ["Dodeljeno", count("assigned")],
          ["Poslano", count("sent") + count("delivered") + count("listened")],
          ["Poslušano", count("listened")],
          ["Neuspelo", count("failed")],
        ].map(([l, n]) => (
          <div key={l} className="card card-pad" style={{ minWidth: 140 }}>
            <div className="lbl">{l}</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{n}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <table className="tbl">
          <thead>
            <tr>
              <th>Ura</th>
              <th>Družina</th>
              <th>Otrok</th>
              <th>Pravljica</th>
              <th>Vrsta</th>
              <th>Stanje</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="hint">
                  Nocoj še ni dodeljenih pravljic.
                </td>
              </tr>
            ) : null}
            {rows.map(({ s, parent, child, episode }) => (
              <tr key={s.id}>
                <td>{localTime(new Date(s.scheduledFor))}</td>
                <td>
                  <Link href={`/admin/druzine/${s.parentId}`}>
                    {maskPhone(parent?.phoneE164 ?? null)}
                  </Link>
                </td>
                <td>{child?.nickname ?? `Otrok ${child?.position ?? ""}`}</td>
                <td>{episode ? `${episode.number ?? "—"} · ${episode.title}` : "—"}</td>
                <td>{s.kind === "pilot" ? "prva" : s.isRepeat ? "ponovitev" : "večerna"}</td>
                <td>
                  <span
                    className={
                      s.status === "failed"
                        ? "chip chip-err"
                        : s.status === "assigned"
                          ? "chip"
                          : "chip chip-ok"
                    }
                  >
                    {STATUS[s.status]}
                  </span>
                  {s.status === "failed" ? (
                    <div className="hint" style={{ marginTop: 4 }}>
                      {s.nextAttemptAt
                        ? `Poskus ${s.attempts ?? 1}/4 · naslednji ob ${localTime(new Date(s.nextAttemptAt))}`
                        : `Končno po ${s.attempts ?? 0} poskusih`}
                      {s.lastError ? ` · ${s.lastError}` : ""}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
