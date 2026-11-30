"use client";

import { useActionState } from "react";
import { requestLogin, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLogin, {});
  if (state.sent) {
    return <p className="ok">Povezava je poslana. Odpri e-pošto in klikni povezavo.</p>;
  }
  return (
    <form action={action}>
      <div className="field">
        <label className="lbl" htmlFor="email">
          E-pošta
        </label>
        <input id="email" name="email" type="email" className="in" required autoComplete="email" />
      </div>
      {state.error ? (
        <p className="err" role="alert">
          {state.error}
        </p>
      ) : null}
      <button
        className="btnp"
        type="submit"
        disabled={pending}
        style={{ width: "100%", justifyContent: "center" }}
      >
        Pošlji povezavo
      </button>
    </form>
  );
}
