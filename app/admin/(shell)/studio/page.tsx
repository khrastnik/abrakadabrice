import Link from "next/link";
import { getAdminCtx } from "@/server/context";
import { PageHead } from "@/ui/page-head";
import { StatusChip } from "@/ui/status-chip";

export default async function StudioList() {
  const ctx = await getAdminCtx();
  const [eps, worlds] = await Promise.all([ctx.repo.episodes.list(), ctx.repo.worlds.list()]);
  const toRecord = eps.filter((e) => ["approved", "recording", "recorded"].includes(e.status));
  return (
    <>
      <PageHead
        title="Studio"
        sub="Odobrene pravljice za snemanje. Studio se odpre čez cel zaslon (tablica ali računalnik)."
      />
      <div className="card">
        <table className="tbl">
          <thead>
            <tr>
              <th>Naslov</th>
              <th>Svet</th>
              <th>Stanje</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {toRecord.length === 0 ? (
              <tr>
                <td colSpan={4} className="hint">
                  Ni odobrenih pravljic. Odobri osnutek v{" "}
                  <Link href="/admin/pravljice">Pravljicah</Link>.
                </td>
              </tr>
            ) : null}
            {toRecord.map((e) => (
              <tr key={e.id}>
                <td>{e.title}</td>
                <td>{worlds.find((w) => w.id === e.worldId)?.name}</td>
                <td>
                  <StatusChip status={e.status} />
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <Link className="btnp" href={`/admin/studio/${e.id}`} style={{ height: 30 }}>
                    Snemaj
                  </Link>{" "}
                  <Link
                    className="btn"
                    href={`/admin/studio/${e.id}/objava`}
                    style={{ height: 30 }}
                  >
                    Poslušaj in objavi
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
