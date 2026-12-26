"use client";

import { useActionState } from "react";
import type { TemplateInfo } from "@/infrastructure/whatsapp/template-api";
import { submitTemplate, type TemplateState } from "./actions";

const STATUS: Record<string, string> = {
  APPROVED: "odobrena",
  PENDING: "čaka na odobritev",
  REJECTED: "zavrnjena",
  PAUSED: "začasno ustavljena",
  DISABLED: "onemogočena",
};

export function WhatsAppCard(props: {
  configured: boolean;
  sending: boolean;
  template: TemplateInfo | null;
  error: string | null;
}) {
  const [state, action, pending] = useActionState<TemplateState, FormData>(submitTemplate, {});
  const template = state.template ?? props.template;
  const error = state.error ?? props.error;
  return (
    <div className="card card-pad" style={{ maxWidth: 560, marginTop: 16 }}>
      <div className="lbl">WhatsApp</div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
        <li>Pošiljanje: {props.sending ? "pravo, samo na testnega prejemnika" : "simulirano"}</li>
        <li>
          Večerna predloga:{" "}
          {!props.configured
            ? "povezava z Meto ni nastavljena"
            : template
              ? `${STATUS[template.status] ?? template.status} · kategorija ${template.category}`
              : error
                ? "stanja ni mogoče prebrati"
                : "še ni oddana"}
        </li>
      </ul>
      {template?.rejectedReason ? (
        <p className="err">Razlog zavrnitve: {template.rejectedReason}</p>
      ) : null}
      {template && template.category !== "UTILITY" ? (
        <p className="err">Meta predloge ni uvrstila v Utility. Sporočila bodo okoli 4× dražja.</p>
      ) : null}
      {error ? (
        <p className="err" role="alert">
          {error}
        </p>
      ) : null}
      {props.configured && !template && !error ? (
        <form action={action} style={{ marginTop: 12 }}>
          <button className="btnp" type="submit" disabled={pending}>
            Oddaj predlogo v odobritev
          </button>
        </form>
      ) : null}
    </div>
  );
}
