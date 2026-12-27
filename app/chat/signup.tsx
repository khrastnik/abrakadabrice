"use client";

import { useState } from "react";

/** Prijava v simuliran WhatsApp; starši na spletni strani odprejo pravega. */
export function SignupForm() {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setBusy(true);
    const res = await fetch("/api/chat/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone, source: "simulacija" }),
    });
    const json = (await res.json()) as { error?: string };
    if (res.ok) {
      window.location.reload();
      return;
    }
    setBusy(false);
    setError(json.error ?? "Ni uspelo. Poskusi znova.");
  };

  return (
    <main className="np">
      <div className="landing legal">
        <h1>Simuliran WhatsApp</h1>
        <p>Preizkus pogovora v brskalniku. Odprejo ga samo testne številke.</p>
        <form
          className="signup"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            type="tel"
            autoComplete="tel"
            required
            aria-label="Tvoja telefonska številka"
            placeholder="040 123 456"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <button className="cta" type="submit" disabled={busy}>
            {busy ? "Odpiram …" : "Odpri klepet"}
          </button>
        </form>
        {error ? (
          <p role="alert" style={{ color: "var(--blush)" }}>
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
