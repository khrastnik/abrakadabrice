"use client";

import { useActionState } from "react";
import type { TemplateInfo } from "@/infrastructure/whatsapp/template-api";
import {
  connectWhatsApp,
  submitTemplate,
  updateProfile,
  type ConnectState,
  type ProfileState,
  type TemplateState,
} from "./actions";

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
  /** Številka, na katero vodita gumb in QR koda na spletni strani. */
  publicNumber: string;
  /** null = ni znano (manjka WHATSAPP_APP_ID ali Meta ne odgovori). */
  connected: boolean | null;
  template: TemplateInfo | null;
  error: string | null;
}) {
  const [state, action, pending] = useActionState<TemplateState, FormData>(submitTemplate, {});
  const [link, connect, connecting] = useActionState<ConnectState, FormData>(connectWhatsApp, {});
  const [profile, saveProfile, saving] = useActionState<ProfileState, FormData>(updateProfile, {});
  const connected = link.connected ?? props.connected;
  const template = state.template ?? props.template;
  const error = state.error ?? link.error ?? props.error;
  return (
    <div className="card card-pad" style={{ maxWidth: 560, marginTop: 16 }}>
      <div className="lbl">WhatsApp</div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
        <li>Pošiljanje: {props.sending ? "pravo, samo na testnega prejemnika" : "simulirano"}</li>
        <li>Številka na spletni strani: +{props.publicNumber}</li>
        {connected !== null ? (
          <li>
            Prejem sporočil:{" "}
            {connected ? "vklopljen" : "izklopljen, sporočila staršev ne pridejo do nas"}
          </li>
        ) : null}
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
      {connected === false ? (
        <form action={connect} style={{ marginTop: 12 }}>
          <button className="btnp" type="submit" disabled={connecting}>
            Vklopi prejem sporočil
          </button>
        </form>
      ) : null}
      {props.sending ? (
        <form action={saveProfile} style={{ marginTop: 12 }}>
          <button className="btnp" type="submit" disabled={saving}>
            Uredi profil in ukaze
          </button>
          <p style={{ fontSize: 13, margin: "6px 0 0" }}>
            Vpiše sliko, opis, spletno stran in seznam ukazov, ki ga starš odpre z znakom »/«.
          </p>
          {profile.ok ? <p role="status">Profil in ukazi so posodobljeni.</p> : null}
          {profile.error ? (
            <p className="err" role="alert">
              {profile.error}
            </p>
          ) : null}
        </form>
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
