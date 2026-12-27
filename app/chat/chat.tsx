"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Message, WaListRow } from "@/modules/families/types";

const time = (iso: string) =>
  new Intl.DateTimeFormat("sl-SI", {
    timeZone: "Europe/Ljubljana",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
const day = (iso: string) =>
  new Intl.DateTimeFormat("sl-SI", {
    timeZone: "Europe/Ljubljana",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));

/** Povezave v besedilu so klikljive kot v WhatsAppu. */
const linkify = (body: string) =>
  body.split(/(https?:\/\/\S+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" style={{ wordBreak: "break-all" }}>
        {part}
      </a>
    ) : (
      part
    ),
  );

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState<{ title: string; rows: WaListRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [sending, setSending] = useState(false);
  const [next, setNext] = useState<string | null>(null);
  const lastRef = useRef<string | undefined>(undefined);
  const bodyRef = useRef<HTMLDivElement>(null);

  const poll = useCallback(async () => {
    const q = lastRef.current ? `?since=${encodeURIComponent(lastRef.current)}` : "";
    const res = await fetch(`/api/chat/messages${q}`, { cache: "no-store" });
    if (res.status === 410 || res.status === 401) {
      setGone(true);
      return;
    }
    const json = (await res.json()) as {
      messages?: Message[];
      next?: string | null;
      error?: string;
    };
    if (!res.ok) {
      setError(json.error ?? "Napaka");
      return;
    }
    setError(null);
    setNext(json.next ?? null);
    if (json.messages?.length) {
      lastRef.current = json.messages.at(-1)!.createdAt;
      setMessages((m) => {
        const ids = new Set(m.map((x) => x.id));
        return [...m, ...json.messages!.filter((x) => !ids.has(x.id))];
      });
    }
  }, []);

  useEffect(() => {
    void poll();
    const t = window.setInterval(() => void poll(), 2500);
    return () => window.clearInterval(t);
  }, [poll]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const send = async (input: { text: string } | { replyId: string; title: string }) => {
    setSending(true);
    setSheet(null);
    const res = await fetch("/api/chat/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) setError(((await res.json()) as { error?: string }).error ?? "Napaka");
    setSending(false);
    await poll();
  };

  const leave = async () => {
    await fetch("/api/chat/logout", { method: "POST" });
    window.location.href = "/chat";
  };

  if (gone) {
    return (
      <main
        className="wa"
        style={{ alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}
      >
        <p>Pogovor ne obstaja več.</p>
        <button type="button" className="wa-action" onClick={leave}>
          Začni znova
        </button>
      </main>
    );
  }

  // Gumbi zadnjega sporočila z dejanji so poudarjeni; starejši ostanejo uporabni, a umirjeni.
  const hasActions = (m: Message) =>
    m.direction === "out" && ["buttons", "template", "cta", "list"].includes(m.payload.kind);
  const lastActionId = [...messages].reverse().find(hasActions)?.id;
  let lastDay = "";
  return (
    <main className="wa">
      <header className="wa-head">
        <div className="wa-avatar" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 32 32">
            <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F6C96B" />
          </svg>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600 }}>Abrakadabrica</div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Poslovni račun</div>
        </div>
        <button
          type="button"
          onClick={leave}
          style={{ background: "none", border: 0, color: "#fff", fontSize: 12, cursor: "pointer" }}
        >
          Druga številka
        </button>
      </header>
      <div className="wa-sim">
        Simulacija WhatsAppa{next ? <strong data-testid="wa-next"> · {next}</strong> : null}
      </div>
      {error ? (
        <div role="alert" className="wa-sim" style={{ background: "#fde8e6", color: "#b3261e" }}>
          {error}
        </div>
      ) : null}
      <div className="wa-body" ref={bodyRef} data-testid="wa-body">
        {messages.map((m) => {
          const d = day(m.createdAt);
          const showDay = d !== lastDay;
          lastDay = d;
          const p = m.payload;
          return (
            <div key={m.id} style={{ display: "contents" }}>
              {showDay ? <div className="wa-day">{d}</div> : null}
              <div
                className={`wa-row ${m.direction === "in" ? "out" : ""}`}
                data-testid={`msg-${m.direction}`}
              >
                <div
                  className={`wa-stack${hasActions(m) && m.id !== lastActionId ? " wa-old" : ""}`}
                >
                  <div className="wa-bubble">
                    {p.kind === "audio" ? (
                      <div>
                        <audio
                          controls
                          src={p.url}
                          preload="none"
                          style={{ width: 240 }}
                          aria-label={p.title}
                        />
                        <div className="wa-footer">🎧 {p.title}</div>
                      </div>
                    ) : p.kind === "reply" ? (
                      p.title
                    ) : (
                      linkify(p.body)
                    )}
                    {"footer" in p && p.footer ? <div className="wa-footer">{p.footer}</div> : null}
                    <div className="wa-meta">{time(m.createdAt)}</div>
                  </div>
                  {hasActions(m) &&
                  (p.kind === "buttons" ||
                    p.kind === "template" ||
                    p.kind === "cta" ||
                    p.kind === "list") ? (
                    <div className="wa-actions">
                      {p.kind === "cta" ? (
                        <a className="wa-action" href={p.url} target="_blank" rel="noreferrer">
                          ↗ {p.label}
                        </a>
                      ) : null}
                      {p.kind === "template" ? (
                        <a className="wa-action" href={p.url.url} target="_blank" rel="noreferrer">
                          ↗ {p.url.label}
                        </a>
                      ) : null}
                      {p.kind === "buttons" || p.kind === "template"
                        ? p.buttons.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              className="wa-action"
                              disabled={sending}
                              onClick={() => send({ replyId: b.id, title: b.title })}
                            >
                              {b.title}
                            </button>
                          ))
                        : null}
                      {p.kind === "list" ? (
                        <button
                          type="button"
                          className="wa-action"
                          disabled={sending}
                          onClick={() => setSheet({ title: p.button, rows: p.rows })}
                        >
                          ☰ {p.button}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <form
        className="wa-input"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          setText("");
          void send({ text: t });
        }}
      >
        <input
          aria-label="Sporočilo"
          placeholder="Sporočilo · npr. MENI"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="wa-send" type="submit" aria-label="Pošlji" disabled={sending}>
          ➤
        </button>
      </form>
      {sheet ? (
        <div className="wa-sheet-back" onClick={() => setSheet(null)}>
          <div
            className="wa-sheet"
            role="dialog"
            aria-label={sheet.title}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>{sheet.title}</h3>
            {sheet.rows.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => send({ replyId: r.id, title: r.title })}
              >
                {r.title}
                {r.description ? <small>{r.description}</small> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </main>
  );
}
