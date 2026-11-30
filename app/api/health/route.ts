import { NextResponse } from "next/server";
import { getEnv } from "@/config/env";

export const dynamic = "force-dynamic";

export function GET() {
  const env = getEnv();
  return NextResponse.json({
    ok: true,
    backend: env.backend,
    llm: env.llm,
    transcription: env.transcription,
  });
}
