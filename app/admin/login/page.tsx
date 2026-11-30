import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="adm" style={{ alignItems: "center", justifyContent: "center" }}>
      <div className="card card-pad" style={{ width: 360 }}>
        <div className="adm-brand" style={{ padding: "0 0 12px" }}>
          <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F2C66D" />
          </svg>
          Abrakadabrica
          <span className="chip" style={{ marginLeft: "auto" }}>
            admin
          </span>
        </div>
        <h1 style={{ fontSize: 18, margin: "0 0 4px" }}>Prijava</h1>
        <p className="hint" style={{ marginBottom: 16 }}>
          Na e-mail pošljemo povezavo za prijavo. Seja velja 12 ur.
        </p>
        {error ? <p className="err">Prijava ni uspela. Poskusi znova.</p> : null}
        <LoginForm />
      </div>
    </main>
  );
}
