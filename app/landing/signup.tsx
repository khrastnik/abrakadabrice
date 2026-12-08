"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type World = { slug: string; name: string; description: string };

export function SignupForm({ worlds, colors }: { worlds: World[]; colors: string[] }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [world, setWorld] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (worldSlug: string | null) => {
    setError(null);
    if (!phone.trim()) {
      setWorld(worldSlug);
      input.current?.focus();
      input.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setError("Vpiši svojo telefonsko številko.");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/chat/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone, world: worldSlug, source: "landing" }),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(json.error ?? "Ni uspelo. Poskusi znova.");
      return;
    }
    router.push("/chat");
  };

  const chosen = worlds.find((w) => w.slug === world);

  return (
    <>
      <section className="hero">
        <div>
          <h1>Vsak večer nova pravljica za lahko noč</h1>
          <p>
            Pet minut, posneto z živim glasom. Prispe v WhatsApp ob 19:30, ti samo pritisneš
            predvajaj.
          </p>
          <form
            className="signup"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(world);
            }}
          >
            <input
              ref={input}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-label="Tvoja telefonska številka"
              placeholder="040 123 456"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <button className="cta" type="submit" disabled={busy}>
              {busy ? "Odpiram …" : "Začni v WhatsAppu"}
            </button>
          </form>
          {chosen ? <p style={{ fontSize: 15, margin: "10px 0 0" }}>Svet: {chosen.name}</p> : null}
          {error ? (
            <p role="alert" style={{ color: "var(--blush)", fontSize: 15, margin: "10px 0 0" }}>
              {error}
            </p>
          ) : null}
          <div className="trust">
            <span>✓ Brezplačno v beti</span>
            <span>✓ Brez aplikacije</span>
            <span>✓ Za otroke od 3 do 7 let</span>
          </div>
        </div>
        <div className="scene" aria-hidden="true">
          <svg
            viewBox="0 0 400 300"
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid slice"
          >
            {[
              [40, 40],
              [120, 80],
              [330, 50],
              [260, 30],
              [180, 20],
              [360, 120],
              [70, 120],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={i % 2 ? 2 : 3} fill="#FFF4E0" opacity="0.8" />
            ))}
            <path d="M300 40a46 46 0 1 0 33 78 38 38 0 0 1-33-78z" fill="#F6C96B" />
            <path d="M0 250 Q100 190 200 230 T400 220 V300 H0z" fill="#2b2566" />
            <path d="M0 270 Q120 230 240 262 T400 250 V300 H0z" fill="#352e7a" />
          </svg>
        </div>
      </section>

      <h2>Izberi svet, ki ga bo otrok imel rad</h2>
      <p style={{ color: "#e9e2f8", margin: 0 }}>
        Vsak svet ima svoje junake, ki se vračajo iz večera v večer. Svet lahko kadarkoli zamenjaš.
      </p>
      <div className="worlds">
        {worlds.map((w, i) => (
          <div
            key={w.slug}
            className="world-card"
            style={{ background: colors[i % colors.length] }}
          >
            <h3>{w.name}</h3>
            <p style={{ margin: 0 }}>{w.description}</p>
            <button type="button" disabled={busy} onClick={() => submit(w.slug)}>
              Začni v tem svetu
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
