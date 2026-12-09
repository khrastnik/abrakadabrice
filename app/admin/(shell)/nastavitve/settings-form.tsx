"use client";

import { useActionState } from "react";
import type { AppSettings } from "@/modules/settings/types";
import { saveSettings, type SettingsState } from "./actions";

export function SettingsForm({ settings }: { settings: AppSettings }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  return (
    <form action={action} className="card card-pad" style={{ maxWidth: 560 }}>
      <div className="field">
        <label className="lbl" htmlFor="narrators">
          Pripovedovalci (ločeni z vejico)
        </label>
        <input
          id="narrators"
          name="narrators"
          className="in"
          defaultValue={settings.narrators.join(", ")}
        />
        <div className="hint">Ime se pokaže v predvajalniku: „pripoveduje Maja“.</div>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="defaultDeliveryTime">
          Privzeta ura dostave
        </label>
        <input
          id="defaultDeliveryTime"
          name="defaultDeliveryTime"
          className="in"
          style={{ width: 120 }}
          defaultValue={settings.defaultDeliveryTime}
        />
        <div className="hint">Europe/Ljubljana, med 18:00 in 21:30.</div>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="teleprompterWpm">
          Hitrost teleprompterja (besed na minuto)
        </label>
        <input
          id="teleprompterWpm"
          name="teleprompterWpm"
          type="number"
          className="in"
          style={{ width: 120 }}
          defaultValue={settings.teleprompterWpm}
        />
      </div>
      <div className="field">
        <label className="lbl" htmlFor="minWorldStock">
          Najmanjša zaloga sveta za izbiro
        </label>
        <input
          id="minWorldStock"
          name="minWorldStock"
          type="number"
          className="in"
          style={{ width: 120 }}
          defaultValue={settings.minWorldStock}
        />
        <div className="hint">
          Svet je privzet ali v seznamu »Druga tema« šele pri toliko objavljenih epizodah (PRD: 14).
          Za preizkus nastavi 1.
        </div>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="simAllowedPhones">
          Testne številke za simulacijo
        </label>
        <textarea
          id="simAllowedPhones"
          name="simAllowedPhones"
          className="in"
          rows={4}
          style={{ width: 280, height: "auto", padding: 8 }}
          placeholder={"040 123 456\n031 987 654"}
          defaultValue={(settings.simAllowedPhones ?? []).join("\n")}
        />
        <div className="hint">
          Ena številka na vrstico. Samo te številke lahko odprejo simuliran WhatsApp na /landing.
          Prazno = vsakdo (ni priporočeno na produkciji). Prava integracija z WhatsAppom bo številko
          preverila sama.
        </div>
      </div>
      <div className="field">
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" name="betaMode" defaultChecked={settings.betaMode} /> Beta način
          (brez plačila)
        </label>
        <label className="row" style={{ gap: 8, marginTop: 6 }}>
          <input type="checkbox" name="betaIgnoreTrial" defaultChecked={settings.betaIgnoreTrial} />{" "}
          V beti se dostava po izteku triala ne ustavi
        </label>
      </div>
      {state.error ? (
        <p className="err" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p className="ok" role="status">
          Shranjeno.
        </p>
      ) : null}
      <button className="btnp" type="submit" disabled={pending}>
        Shrani nastavitve
      </button>
    </form>
  );
}
