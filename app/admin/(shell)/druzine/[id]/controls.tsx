"use client";

import { useState, useTransition } from "react";
import { revealPhoneAction, setParentStatusAction } from "./actions";

export function FamilyControls({ parentId, status }: { parentId: string; status: string }) {
  const [phone, setPhone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="row">
      {phone ? (
        <span className="chip">{phone}</span>
      ) : (
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => start(async () => setPhone(await revealPhoneAction(parentId)))}
        >
          Prikaži številko
        </button>
      )}
      {status === "stopped" ? (
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => start(() => setParentStatusAction(parentId, "beta"))}
        >
          Nastavi na beta
        </button>
      ) : (
        <button
          type="button"
          className="btnd"
          disabled={pending}
          onClick={() => start(() => setParentStatusAction(parentId, "stopped"))}
        >
          Ustavi
        </button>
      )}
    </div>
  );
}
