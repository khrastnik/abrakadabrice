import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminCtx } from "@/server/context";
import { PageHead } from "@/ui/page-head";
import { maskPhone } from "@/modules/families/phone";
import { PARENT_STATUS_LABEL, type Message } from "@/modules/families/types";
import { localDate, localTime } from "@/modules/families/time";
import { FamilyControls } from "./controls";

export const dynamic = "force-dynamic";

function describe(m: Message): string {
  const p = m.payload;
  switch (p.kind) {
    case "reply":
      return `▸ ${p.title}`;
    case "audio":
      return `🎧 ${p.title}`;
    case "buttons":
      return `${p.body}  [${p.buttons.map((b) => b.title).join(" · ")}]`;
    case "list":
      return `${p.body}  [seznam: ${p.rows.length} vrstic]`;
    case "cta":
      return `${p.body}  [${p.label}]`;
    case "template":
      return `${p.body}  [${p.url.label} · ${p.buttons.map((b) => b.title).join(" · ")}]`;
    default:
      return p.body;
  }
}

export default async function Family({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminCtx();
  const parent = await ctx.families.parents.get(id);
  if (!parent) notFound();
  const [children, consents, stories, messages] = await Promise.all([
    ctx.families.children.list(id),
    ctx.families.consents.list(id),
    ctx.families.stories.list({ parentId: id }),
    ctx.families.messages.list(id),
  ]);
  const childCards = await Promise.all(
    children.map(async (c) => {
      const world = c.currentWorldId ? await ctx.repo.worlds.get(c.currentWorldId) : null;
      const sched = await ctx.families.schedules.getByChild(c.id);
      const progress = c.currentWorldId
        ? await ctx.families.progress.get(c.id, c.currentWorldId)
        : null;
      return { c, world, sched, progress };
    }),
  );
  const episodes = new Map(
    await Promise.all(
      stories.map(async (s) => [s.id, await ctx.repo.episodes.get(s.episodeId)] as const),
    ),
  );
  return (
    <>
      <PageHead
        title={maskPhone(parent.phoneE164)}
        sub={`${PARENT_STATUS_LABEL[parent.status]} · od ${localDate(new Date(parent.createdAt))} · vir ${parent.source ?? "—"}`}
      >
        <Link className="btn" href="/admin/druzine">
          Vse družine
        </Link>
        <FamilyControls parentId={parent.id} status={parent.status} />
      </PageHead>
      <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <section>
          <div className="lbl">Otroci</div>
          {childCards.length === 0 ? (
            <p className="hint">Še ni otrok (onboarding ni končan).</p>
          ) : null}
          {childCards.map(({ c, world, sched, progress }) => (
            <div key={c.id} className="card card-pad" style={{ marginBottom: 10 }}>
              <strong>{c.nickname ?? `Otrok ${c.position}`}</strong>
              <div className="hint">
                {world?.name ?? "brez sveta"} · naslednja epizoda {progress?.nextNumber ?? 1} · ob{" "}
                {sched?.localTime ?? "—"}
                {sched?.pausedUntil ? ` · premor do ${localDate(new Date(sched.pausedUntil))}` : ""}
              </div>
            </div>
          ))}
          <div className="lbl" style={{ marginTop: 16 }}>
            Dostave
          </div>
          <div className="card">
            <table className="tbl">
              <tbody>
                {stories.length === 0 ? (
                  <tr>
                    <td className="hint">Še ni dostav.</td>
                  </tr>
                ) : null}
                {stories.map((s) => (
                  <tr key={s.id}>
                    <td>{s.deliveryDate}</td>
                    <td>{episodes.get(s.id)?.title ?? "—"}</td>
                    <td>
                      <span className="chip">{s.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lbl" style={{ marginTop: 16 }}>
            Privolitve
          </div>
          {consents.map((c) => (
            <div key={c.id} className="hint" style={{ marginBottom: 6 }}>
              {localDate(new Date(c.createdAt))} {localTime(new Date(c.createdAt))} ·{" "}
              {c.consentVersion} · {c.source}
              {c.revokedAt ? ` · preklicana ${localDate(new Date(c.revokedAt))}` : " · veljavna"}
            </div>
          ))}
        </section>
        <section>
          <div className="lbl">Pogovor</div>
          <div
            className="card card-pad"
            style={{ maxHeight: 640, overflowY: "auto", fontSize: 13 }}
          >
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  margin: "6px 0",
                  textAlign: m.direction === "in" ? "right" : "left",
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    maxWidth: "85%",
                    padding: "6px 10px",
                    borderRadius: 8,
                    background: m.direction === "in" ? "#d9fdd3" : "#f1efea",
                    whiteSpace: "pre-wrap",
                    textAlign: "left",
                  }}
                >
                  {describe(m)}
                </span>
                <div className="hint" style={{ fontSize: 11 }}>
                  {localTime(new Date(m.createdAt))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
