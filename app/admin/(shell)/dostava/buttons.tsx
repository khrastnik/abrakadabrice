"use client";

import { useState, useTransition } from "react";
import {
  assignTodayAction,
  sendDueAction,
  simulateNextEveningAction,
  type DeliveryActionResult,
} from "./actions";

export function DeliveryButtons() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<DeliveryActionResult | null>(null);
  const run = (fn: () => Promise<DeliveryActionResult>) => start(async () => setResult(await fn()));
  return (
    <div className="card card-pad" style={{ marginBottom: 16 }}>
      <div className="row">
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => run(assignTodayAction)}
        >
          Dodeli nocojšnje pravljice
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => run(() => sendDueAction(false))}
        >
          Pošlji zapadle
        </button>
        <button
          type="button"
          className="btnp"
          disabled={pending}
          onClick={() => run(() => sendDueAction(true))}
        >
          Simuliraj večer (pošlji vse nocojšnje zdaj)
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => run(simulateNextEveningAction)}
        >
          Simuliraj naslednji večer
        </button>
      </div>
      <p className="hint" style={{ margin: "8px 0 0" }}>
        Samodejno: runner `/api/internal/jobs/run` vsako minuto (po 15:30 dodeli, ob uri pošlje). Do
        nastavitve crona uporabi gumbe.
      </p>
      {result ? (
        <p className={result.ok ? "ok" : "err"} role="status" style={{ margin: "8px 0 0" }}>
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
