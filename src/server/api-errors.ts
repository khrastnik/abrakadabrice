import { NextResponse } from "next/server";
import { MissingServiceKeyError } from "./system";

export function apiError(e: unknown) {
  if (e instanceof MissingServiceKeyError) {
    return NextResponse.json({ error: e.message, code: "missing_service_key" }, { status: 503 });
  }
  const msg = e instanceof Error ? e.message : "Napaka";
  return NextResponse.json({ error: msg }, { status: 400 });
}
