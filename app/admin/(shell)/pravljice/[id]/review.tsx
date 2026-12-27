"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { EpisodeBundle } from "@/modules/episodes/service";
import type { World } from "@/modules/worlds/types";
import { WPM, type Section, type SectionKey } from "@/modules/episodes/types";
import { countWords } from "@/modules/episodes/checks";
import { wordDiff } from "@/modules/episodes/diff";
import { useLeaveGuard } from "@/ui/use-leave-guard";
import { fmtTime, MIC_WAITING_HINT, useMediaRecorder } from "@/ui/use-media-recorder";
import {
  addTextCommentAction,
  applyCommentsAction,
  approveAction,
  regenerateAction,
  resolveCommentAction,
  rewriteSectionAction,
  saveEditAction,
  type ActionResult,
} from "./actions";

type Props = { bundle: EpisodeBundle; world: World | null; commentAudio: Record<string, string> };

const SOURCE_LABEL: Record<string, string> = {
  ai: "AI",
  manual: "ročno",
  ai_comments: "AI po komentarjih",
  regenerate: "ustvarjeno znova",
};

/** Napaka in nedokončani komentarji preživijo novo verzijo; polja z besedilom se napolnijo znova. */
export function Review(props: Props) {
  const [error, setError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  return (
    <Editor
      key={props.bundle.current?.id ?? "none"}
      {...props}
      error={error}
      setError={setError}
      commentText={commentText}
      setCommentText={setCommentText}
    />
  );
}

type EditorProps = Props & {
  error: string | null;
  setError: (e: string | null) => void;
  commentText: Record<string, string>;
  setCommentText: (c: Record<string, string>) => void;
};

function Editor({
  bundle,
  world,
  commentAudio,
  error,
  setError,
  commentText,
  setCommentText,
}: EditorProps) {
  const router = useRouter();
  const { episode, current, versions, comments, input } = bundle;
  const [busy, startTransition] = useTransition();
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [title, setTitle] = useState(current?.title ?? "");
  const [teaser, setTeaser] = useState(current?.teaser ?? "");
  const [sections, setSections] = useState<Section[]>(current?.sections ?? []);
  const [rewriteFor, setRewriteFor] = useState<SectionKey | null>(null);
  const [rewriteText, setRewriteText] = useState("");
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenText, setRegenText] = useState("");
  const [diffVersion, setDiffVersion] = useState<number | null>(null);
  const [voiceFor, setVoiceFor] = useState<SectionKey | null>(null);
  const mic = useMediaRecorder(60, (blob) => {
    if (voiceFor) sendVoice(voiceFor, blob);
  });

  const readOnly = episode.status === "published" || episode.status === "archived";
  const dirty =
    !!current &&
    (title !== current.title ||
      teaser !== current.teaser ||
      sections.some((s, i) => s.text !== current.sections[i]?.text));
  const totalWords = sections.reduce((n, s) => n + countWords(s.text), 0);
  const openComments = comments.filter((c) => c.status === "open");
  const check = current?.checkerResult;

  const act = (label: string, fn: () => Promise<ActionResult>) => {
    setError(null);
    setBusyLabel(label);
    startTransition(async () => {
      const r = await fn();
      setBusyLabel(null);
      if (!r.ok) setError(r.error ?? "Napaka");
      router.refresh();
    });
  };

  const save = () =>
    saveEditAction(episode.id, {
      title,
      teaser,
      sections: sections.map((s) => ({ key: s.key, text: s.text })),
    });

  /** AI dela na shranjeni verziji, zato ročne popravke najprej shranimo. */
  const actOnSaved = (label: string, fn: () => Promise<ActionResult>) =>
    act(label, async () => {
      if (dirty) {
        const saved = await save();
        if (!saved.ok) return saved;
      }
      return fn();
    });

  useLeaveGuard(
    !readOnly && (dirty || Object.values(commentText).some((c) => c.trim())),
    "Imaš neshranjene spremembe. Če odideš, se izgubijo. Želiš oditi?",
  );

  const recordVoice = async (key: SectionKey) => {
    if (!mic.recording) {
      setVoiceFor(key);
      await mic.start();
      return;
    }
    sendVoice(key, await mic.stop());
  };

  const sendVoice = (key: SectionKey, blob: Blob) => {
    setVoiceFor(null);
    setBusyLabel("Prepisujem zvočni komentar …");
    startTransition(async () => {
      const fd = new FormData();
      fd.append("audio", blob, "komentar.webm");
      fd.append("sectionKey", key);
      const res = await fetch(`/api/admin/episodes/${episode.id}/voice-comment`, {
        method: "POST",
        body: fd,
      });
      setBusyLabel(null);
      if (!res.ok) setError("Zvočni komentar ni uspel");
      router.refresh();
    });
  };

  const diff = useMemo(() => {
    if (diffVersion == null) return null;
    const v = versions.find((x) => x.version === diffVersion);
    const prev = versions.find((x) => x.version === diffVersion - 1);
    if (!v || !prev) return null;
    return v.sections
      .map((s) => ({ s, old: prev.sections.find((p) => p.key === s.key)?.text ?? "" }))
      .filter(({ s, old }) => s.text !== old);
  }, [diffVersion, versions]);

  if (!current) return <div className="card card-pad">Osnutek še nima besedila.</div>;

  return (
    <div className="grid3">
      {/* Levo: kontekst */}
      <aside className="card card-pad" style={{ fontSize: 13 }}>
        <div className="lbl">Zamisel</div>
        {input?.keywords.length ? (
          <div className="row" style={{ gap: 4, marginBottom: 8 }}>
            {input.keywords.map((k) => (
              <span key={k} className="kw-chip">
                {k}
              </span>
            ))}
          </div>
        ) : null}
        <p style={{ marginTop: 0, whiteSpace: "pre-wrap" }}>{input?.outline || "—"}</p>
        {input?.aiNote ? <p className="hint">Opomba za AI: {input.aiNote}</p> : null}
        <div className="lbl" style={{ marginTop: 12 }}>
          Svet: {world?.name}
        </div>
        <ul style={{ paddingLeft: 16, margin: 0 }}>
          {world?.characters.map((c) => (
            <li key={c.name}>
              {c.name} – {c.kind}
            </li>
          ))}
        </ul>
        <p className="hint">{world?.ritual}</p>
        <div className="lbl" style={{ marginTop: 12 }}>
          Verzije
        </div>
        <ul style={{ paddingLeft: 0, margin: 0, listStyle: "none" }}>
          {versions
            .slice()
            .reverse()
            .map((v) => (
              <li key={v.id} style={{ marginBottom: 4 }}>
                <button
                  type="button"
                  className={diffVersion === v.version ? "chip chip-pri" : "chip"}
                  style={{ border: 0, cursor: v.version > 1 ? "pointer" : "default" }}
                  disabled={v.version === 1}
                  aria-pressed={diffVersion === v.version}
                  onClick={() => setDiffVersion(diffVersion === v.version ? null : v.version)}
                  title={v.instruction ?? "Pokaži razliko s prejšnjo verzijo"}
                >
                  v{v.version} ·{" "}
                  {v.instruction?.startsWith("Prepiši odsek")
                    ? "prepis odseka"
                    : SOURCE_LABEL[v.source]}
                </button>
              </li>
            ))}
        </ul>
        <div className="hint" style={{ marginTop: 12 }}>
          Strošek AI: {bundle.aiCostEur.toFixed(3)} €
        </div>
      </aside>

      {/* Sredina: besedilo */}
      <section>
        <div className="card card-pad" style={{ marginBottom: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <strong>Verzija {current.version}</strong>
            <span className="hint">
              {totalWords} besed · ~{fmtTime((totalWords / WPM) * 60)} branja
            </span>
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <label className="lbl" htmlFor="title">
              Naslov ({title.length}/40)
            </label>
            <input
              id="title"
              className="in"
              maxLength={40}
              value={title}
              readOnly={readOnly}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="lbl" htmlFor="teaser">
              Napoved ({teaser.length}/120)
            </label>
            <input
              id="teaser"
              className="in"
              maxLength={120}
              value={teaser}
              readOnly={readOnly}
              onChange={(e) => setTeaser(e.target.value)}
            />
          </div>
        </div>

        {diff ? (
          <div className="card card-pad" style={{ marginBottom: 12, background: "#fbfaf7" }}>
            <div className="lbl">
              Razlika v{diffVersion} proti v{(diffVersion ?? 1) - 1}
            </div>
            {diff.length === 0 ? <p className="hint">Brez sprememb v besedilu.</p> : null}
            {diff.map(({ s, old }) => (
              <div key={s.key} style={{ marginBottom: 10, fontSize: 13 }}>
                <strong>{s.label}</strong>
                <p style={{ margin: "4px 0", lineHeight: 1.6 }}>
                  {wordDiff(old, s.text).map((p, i) =>
                    p.type === "same" ? (
                      <span key={i}>{p.text}</span>
                    ) : p.type === "del" ? (
                      <del
                        key={i}
                        style={{ color: "var(--adm-err)", background: "var(--adm-err-soft)" }}
                      >
                        {p.text}
                      </del>
                    ) : (
                      <ins
                        key={i}
                        style={{
                          color: "var(--adm-ok)",
                          background: "var(--adm-ok-soft)",
                          textDecoration: "none",
                        }}
                      >
                        {p.text}
                      </ins>
                    ),
                  )}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {sections.map((s, i) => {
          const words = countWords(s.text);
          const secIssues = check?.deterministic.issues.filter((x) => x.sectionKey === s.key) ?? [];
          const stale = bundle.takes.some(
            (t) => t.sectionKey === s.key && t.isCurrent && t.isStale,
          );
          return (
            <article key={s.key} className="card card-pad" style={{ marginBottom: 12 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <h2 style={{ fontSize: 15, margin: 0 }}>{s.label}</h2>
                <span className="hint">
                  {words} besed · {fmtTime((words / WPM) * 60)}
                  {stale ? (
                    <span className="chip chip-warn" style={{ marginLeft: 6 }}>
                      posnetek ni aktualen
                    </span>
                  ) : null}
                </span>
              </div>
              <textarea
                aria-label={`Besedilo: ${s.label}`}
                className="ta"
                style={
                  {
                    minHeight: 150,
                    marginTop: 8,
                    fontSize: 15,
                    fieldSizing: "content",
                  } as React.CSSProperties
                }
                value={s.text}
                readOnly={readOnly}
                onChange={(e) =>
                  setSections(
                    sections.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)),
                  )
                }
              />
              {secIssues.map((x) => (
                <div key={x.code} className="err">
                  {x.message}
                </div>
              ))}
              {!readOnly ? (
                <div className="row" style={{ marginTop: 8, gap: 6 }}>
                  <input
                    aria-label={`Komentar: ${s.label}`}
                    className="in"
                    style={{ flex: 1 }}
                    placeholder="Komentar k odseku …"
                    value={commentText[s.key] ?? ""}
                    onChange={(e) => setCommentText({ ...commentText, [s.key]: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Dodaj komentar k odseku ${s.label}`}
                    disabled={busy || !(commentText[s.key] ?? "").trim()}
                    onClick={() =>
                      act("Shranjujem komentar …", async () => {
                        const r = await addTextCommentAction(
                          episode.id,
                          s.key,
                          commentText[s.key] ?? "",
                          null,
                        );
                        if (r.ok) setCommentText({ ...commentText, [s.key]: "" });
                        return r;
                      })
                    }
                  >
                    Komentiraj
                  </button>
                  <button
                    type="button"
                    className={mic.recording && voiceFor === s.key ? "btnd" : "btn"}
                    aria-label={
                      mic.recording && voiceFor === s.key
                        ? "Ustavi zvočni komentar"
                        : `Zvočni komentar k odseku ${s.label}`
                    }
                    disabled={busy || (mic.recording && voiceFor !== s.key)}
                    onClick={() => recordVoice(s.key)}
                  >
                    {mic.recording && voiceFor === s.key
                      ? `■ ${fmtTime(mic.seconds)} / ${fmtTime(mic.maxSeconds)}`
                      : "🎙"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                      setRewriteFor(rewriteFor === s.key ? null : s.key);
                      setRewriteText("");
                    }}
                  >
                    Prepiši odsek
                  </button>
                </div>
              ) : null}
              {rewriteFor === s.key ? (
                <div className="row" style={{ marginTop: 8, gap: 6 }}>
                  <input
                    aria-label={`Navodilo za prepis: ${s.label}`}
                    className="in"
                    style={{ flex: 1 }}
                    placeholder="npr. manj napeto, več humorja"
                    value={rewriteText}
                    onChange={(e) => setRewriteText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btnp"
                    disabled={busy}
                    onClick={() =>
                      actOnSaved("AI prepisuje odsek …", async () => {
                        const r = await rewriteSectionAction(episode.id, s.key, rewriteText);
                        setRewriteFor(null);
                        return r;
                      })
                    }
                  >
                    Prepiši
                  </button>
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      {/* Desno: dejanja, komentarji, pregled */}
      <aside style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {!readOnly ? (
          <div
            className="card card-pad"
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
          >
            <button
              type="button"
              className="btnp"
              disabled={busy || dirty || !["draft", "in_review"].includes(episode.status)}
              onClick={() => {
                // Odobritev kljub opozorilu varnostnega pregleda zahteva izrecno potrditev.
                const failed = [
                  ...(check?.deterministic.passed === false
                    ? check.deterministic.issues.map((x) => x.message)
                    : []),
                  ...Object.entries(check?.ai?.gates ?? {})
                    .filter(([, ok]) => !ok)
                    .map(([k]) => k.replaceAll("_", " ")),
                ];
                if (
                  failed.length &&
                  !window.confirm(
                    `Varnostni pregled ima opozorila:\n• ${failed.join("\n• ")}\n\nSi besedilo preveril in ga vseeno odobriš za snemanje?`,
                  )
                )
                  return;
                act("Odobravam …", () => approveAction(episode.id));
              }}
              style={{ justifyContent: "center" }}
            >
              Odobri za snemanje
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || !dirty}
              onClick={() => act("Shranjujem …", save)}
              style={{ justifyContent: "center" }}
            >
              Shrani urejanje
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || openComments.length === 0}
              onClick={() =>
                actOnSaved("AI upošteva komentarje …", () => applyCommentsAction(episode.id))
              }
              style={{ justifyContent: "center" }}
            >
              AI: upoštevaj komentarje ({openComments.length})
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => setRegenOpen(!regenOpen)}
              style={{ justifyContent: "center" }}
            >
              Ustvari znova …
            </button>
            {regenOpen ? (
              <div>
                <input
                  aria-label="Navodilo za novo verzijo"
                  className="in"
                  placeholder="npr. manj napeto, več humorja"
                  value={regenText}
                  onChange={(e) => setRegenText(e.target.value)}
                />
                <button
                  type="button"
                  className="btnp"
                  style={{ marginTop: 6 }}
                  disabled={busy}
                  onClick={() =>
                    actOnSaved("AI piše novo verzijo …", async () => {
                      const r = await regenerateAction(episode.id, regenText);
                      setRegenOpen(false);
                      return r;
                    })
                  }
                >
                  Ustvari novo verzijo
                </button>
              </div>
            ) : null}
            {dirty ? (
              <div className="hint">Neshranjene spremembe. Shrani pred odobritvijo.</div>
            ) : null}
            {episode.status === "approved" ? (
              <div className="hint">Besedilo je zaklenjeno. Sprememba ga vrne v pregled.</div>
            ) : null}
          </div>
        ) : null}
        {busyLabel ? (
          <div className="card card-pad hint" role="status">
            {busyLabel}
          </div>
        ) : null}
        {mic.waiting || mic.error ? (
          <div className="card card-pad hint" role="status">
            {mic.error ?? MIC_WAITING_HINT}
          </div>
        ) : null}
        {error ? (
          <div className="card card-pad err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="card card-pad">
          <div className="lbl">Komentarji ({openComments.length} odprtih)</div>
          {comments.length === 0 ? <p className="hint">Še ni komentarjev.</p> : null}
          {comments
            .slice()
            .reverse()
            .map((c) => (
              <div
                key={c.id}
                style={{ borderTop: "1px solid var(--adm-row)", padding: "8px 0", fontSize: 13 }}
              >
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong>{sections.find((s) => s.key === c.sectionKey)?.label}</strong>
                  <span className={c.status === "open" ? "chip chip-warn" : "chip chip-ok"}>
                    {c.status === "open"
                      ? "odprt"
                      : `razrešen${c.resolvedInVersion ? ` v v${c.resolvedInVersion}` : ""}`}
                  </span>
                </div>
                {c.text ? <p style={{ margin: "4px 0" }}>{c.text}</p> : null}
                {c.kind === "voice" ? (
                  <>
                    {commentAudio[c.id] ? (
                      <audio
                        controls
                        preload="none"
                        src={commentAudio[c.id]}
                        style={{ width: "100%", height: 32 }}
                      />
                    ) : null}
                    <p className="hint" style={{ margin: "4px 0" }}>
                      {c.transcript}
                    </p>
                  </>
                ) : null}
                {c.status === "open" && !readOnly ? (
                  <button
                    type="button"
                    className="btn"
                    style={{ height: 26, fontSize: 12 }}
                    disabled={busy}
                    onClick={() => act("…", () => resolveCommentAction(episode.id, c.id))}
                  >
                    Razreši
                  </button>
                ) : null}
              </div>
            ))}
        </div>

        <div className="card card-pad" style={{ fontSize: 13 }}>
          <div className="lbl">Varnostni pregled</div>
          {check?.deterministic.passed ? (
            <div className="ok">✓ Dolžina, števila, znaki in besede v redu</div>
          ) : (
            check?.deterministic.issues
              .filter((x) => !x.sectionKey)
              .map((x) => (
                <div key={x.code} className="err">
                  ✗ {x.message}
                </div>
              ))
          )}
          {check?.ai ? (
            <>
              <div style={{ marginTop: 8 }}>
                {Object.entries(check.ai.scores).map(([k, v]) => (
                  <span key={k} className="chip" style={{ marginRight: 4, marginBottom: 4 }}>
                    {k} {v}/5
                  </span>
                ))}
              </div>
              <div style={{ marginTop: 4 }}>
                {Object.entries(check.ai.gates).map(([k, v]) => (
                  <div key={k} className={v ? "ok" : "err"}>
                    {v ? "✓" : "✗"} {k.replaceAll("_", " ")}
                  </div>
                ))}
              </div>
              {check.ai.notes.map((n, i) => (
                <p key={i} className="hint" style={{ margin: "4px 0" }}>
                  {n}
                </p>
              ))}
            </>
          ) : (
            <p className="hint">AI pregled se izvede ob novi AI verziji.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
