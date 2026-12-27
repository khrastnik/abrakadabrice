import type { Metadata } from "next";
import "@fontsource/baloo-2/800.css";
import "../parents.css";
import { getChatParentId } from "@/server/chat-session";
import { Chat } from "./chat";
import { SignupForm } from "./signup";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abrakadabrica · klepet", robots: { index: false } };

/** Simuliran WhatsApp za preizkus brez Mete; brez seje pokaže prijavo s številko. */
export default async function ChatPage() {
  return (await getChatParentId()) ? <Chat /> : <SignupForm />;
}
