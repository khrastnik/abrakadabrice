import { AdminNav } from "@/ui/admin-nav";
import { getAdminCtx } from "@/server/context";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAdminCtx();
  const inReview = await ctx.repo.episodes.list({ status: "in_review" });
  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-brand">
          <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F2C66D" />
          </svg>
          Abrakadabrica
          <span className="chip" style={{ marginLeft: "auto" }}>
            admin
          </span>
        </div>
        <AdminNav reviewCount={inReview.length} />
        <div className="adm-user">
          <div>{ctx.admin.email}</div>
          {ctx.env.llm === "fake" || ctx.env.transcription === "fake" ? (
            <div
              style={{ marginTop: 6 }}
              className="chip chip-warn"
              title="Manjkajo ključi; glej PROGRESS.md"
            >
              testni AI / prepis
            </div>
          ) : null}
          <form action="/auth/logout" method="post" style={{ marginTop: 8 }}>
            <button className="btn" type="submit" style={{ height: 28, fontSize: 12 }}>
              Odjava
            </button>
          </form>
        </div>
      </aside>
      <main className="adm-main">{children}</main>
    </div>
  );
}
