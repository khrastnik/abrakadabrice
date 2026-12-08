import type { Metadata } from "next";
import { redirect } from "next/navigation";
import "../parents.css";
import { getChatParentId } from "@/server/chat-session";
import { Chat } from "./chat";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abrakadabrica · klepet", robots: { index: false } };

/** Simuliran WhatsApp (pred integracijo z Meta): vstopna točka za vsakodnevne pravljice. */
export default async function ChatPage() {
  if (!(await getChatParentId())) redirect("/landing");
  return <Chat />;
}
