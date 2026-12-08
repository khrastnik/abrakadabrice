import { NextResponse } from "next/server";
import { clearChat } from "@/server/chat-session";

export async function POST() {
  await clearChat();
  return NextResponse.json({ ok: true });
}
