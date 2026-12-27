"use client";

import { useActionState, useRef, useState } from "react";
import type { World } from "@/modules/worlds/types";
import { EPISODE_KIND_LABEL, WPM, type EpisodeKind } from "@/modules/episodes/types";
import { fmtTime, MIC_WAITING_HINT, useMediaRecorder } from "@/ui/use-media-recorder";
import { createEpisodeAction, type CreateState } from "./actions";

type Props = {
  worlds: (Pick<World, "id" | "name" | "characters" | "places"> & { pilotTaken: boolean })[];
  initialWorldId: string;
};

export function CreateForm({ worlds, initialWorldId }: Props) {
  const [state, action, pending] = useActionState<CreateState, FormData>(createEpisodeAction, {});
  const [worldId, setWorldId] = useState(initialWorldId);
  const [kind, setKind] = useState<EpisodeKind>("regular");
  const [aiNote, setAiNote] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [kwInput, setKwInput] = useState("");
  const [outline, setOutline] = useState("");
  const [targetSeconds, setTargetSeconds] = useState(300);
  const [transcribing, setTranscribing] = useState(false);
  const [dictErr, setDictErr] = useState<string | null>(null);
  const outlineRef = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const mic = useMediaRecorder(120, (blob) => void transcribe(blob));
  const world = worlds.find((w) => w.id === worldId);

  const addKw = (v: string) => {
    const k = v.trim().replace(/,$/, "");
    if (k && !keywords.includes(k)) setKeywords([...keywords, k]);
    setKwInput("");
  };

  const toggleDictation = async () => {
    setDictErr(null);
    if (!mic.recording) {
      caret.current = outlineRef.current?.selectionStart ?? outline.length;
      await mic.start();
      return;
    }
    await transcribe(await mic.stop());
  };

  const transcribe = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const fd = new FormData();
      fd.append("audio", blob, "narek.webm");
      const res = await fetch("/api/admin/transcribe", { method: "POST", body: fd });
      const json = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !json.text) throw new Error(json.error ?? "Prepis ni uspel");
      const at = Math.min(caret.current ?? outline.length, outline.length);
      const before = outline.slice(0, at);
      const after = outline.slice(at);
      const sep = before && !/\s$/.test(before) ? " " : "";
      setOutline(`${before}${sep}${json.text}${after}`);
    } catch (e) {
      setDictErr((e as Error).message);
    } finally {
      setTranscribing(false);
    }
  };

  const suggestions = [
    ...(world?.characters.map((c) => `${c.kind} ${c.name}`) ?? []),
    ...(world?.places ?? []),
  ].filter((s) => !keywords.includes(s));

  return (
    <form action={action} className="grid2" style={{ gridTemplateColumns: "1fr 300px" }}>
      <div className="card card-pad">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="field" style={{ flex: 1 }}>
            <label className="lbl" htmlFor="worldId">
              Svet
            </label>
            <select
              id="worldId"
              name="worldId"
              className="sel"
              value={worldId}
              onChange={(e) => {
                setWorldId(e.target.value);
                if (kind === "pilot" && worlds.find((w) => w.id === e.target.value)?.pilotTaken)
                  setKind("regular");
              }}
            >
              {worlds.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label className="lbl" htmlFor="kind">
              Epizoda
            </label>
            <select
              id="kind"
              name="kind"
              className="sel"
              value={kind}
              onChange={(e) => setKind(e.target.value as EpisodeKind)}
            >
              {Object.entries(EPISODE_KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k} disabled={k === "pilot" && world?.pilotTaken}>
                  {v}
                  {k === "pilot" && world?.pilotTaken ? " – svet ga že ima" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label className="lbl" htmlFor="kw">
            Ključne besede
          </label>
          <div className="row" style={{ gap: 6, marginBottom: 6 }}>
            {keywords.map((k) => (
              <span key={k} className="kw-chip">
                {k}
                <button
                  type="button"
                  aria-label={`Odstrani ${k}`}
                  onClick={() => setKeywords(keywords.filter((x) => x !== k))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <input
            id="kw"
            className="in"
            value={kwInput}
            placeholder="vpiši in pritisni Enter"
            onChange={(e) => setKwInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addKw(kwInput);
              }
            }}
          />
          {suggestions.length ? (
            <div className="hint">
              Predlogi iz sveta:{" "}
              {suggestions.slice(0, 6).map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  style={{ border: 0, cursor: "pointer", marginRight: 4 }}
                  onClick={() => addKw(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          <input type="hidden" name="keywords" value={JSON.stringify(keywords)} />
        </div>
        <div className="field">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <label className="lbl" htmlFor="outline" style={{ margin: 0 }}>
              Okvirna zgodba
            </label>
            <button
              type="button"
              className={mic.recording ? "btnd" : "btn"}
              onClick={toggleDictation}
              disabled={transcribing}
            >
              {mic.recording ? "Ustavi" : "Narekuj"}
            </button>
          </div>
          <textarea
            id="outline"
            name="outline"
            ref={outlineRef}
            className="ta"
            style={{ minHeight: 140, marginTop: 6 }}
            value={outline}
            placeholder="1–5 stavkov: kaj se zgodi. Napiši ali narekuj."
            onChange={(e) => setOutline(e.target.value)}
          />
          {mic.recording ? (
            <div className="row hint" aria-live="polite">
              <span>
                Narekovanje · {fmtTime(mic.seconds)} / {fmtTime(mic.maxSeconds)}
              </span>
              <span className="meter" style={{ width: 120, background: "#e4e1da" }}>
                <div style={{ width: `${Math.min(100, mic.level * 140)}%` }} />
              </span>
            </div>
          ) : null}
          {transcribing ? <div className="hint">Prepisujem …</div> : null}
          {mic.waiting ? (
            <div className="hint" role="status">
              {MIC_WAITING_HINT}
            </div>
          ) : null}
          {mic.error || dictErr ? <div className="err">{mic.error ?? dictErr}</div> : null}
        </div>
        <div className="field">
          <label className="lbl" htmlFor="aiNote">
            Opomba za AI (neobvezno)
          </label>
          <input
            id="aiNote"
            name="aiNote"
            className="in"
            value={aiNote}
            onChange={(e) => setAiNote(e.target.value)}
            placeholder="npr. bolj smešno, brez dialoga v uvodu"
          />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="card card-pad">
          <label className="lbl" htmlFor="targetSeconds">
            Dolžina
          </label>
          <select
            id="targetSeconds"
            name="targetSeconds"
            className="sel"
            value={targetSeconds}
            onChange={(e) => setTargetSeconds(Number(e.target.value))}
          >
            {[240, 300, 360].map((s) => (
              <option key={s} value={s}>
                ~{s / 60} min (≈ {Math.round((s / 60) * WPM)} besed)
              </option>
            ))}
          </select>
        </div>
        <div className="card card-pad hint" style={{ fontSize: 13 }}>
          <strong>Kaj naredi AI</strong>
          <ul style={{ paddingLeft: 18, margin: "6px 0 0" }}>
            <li>Iz zamisli in pravil sveta napiše zgodbo za izbrano dolžino.</li>
            <li>Razdeli jo na 6 odsekov za pregled in snemanje.</li>
            <li>Preveri jezik, dolžino in varnostna pravila.</li>
            <li>Ime otroka ni v zgodbi: epizodo posnamemo enkrat za vse otroke sveta.</li>
          </ul>
        </div>
        {state.error ? (
          <p className="err" role="alert">
            {state.error}
          </p>
        ) : null}
        <button
          className="btnp"
          type="submit"
          disabled={pending || mic.recording || transcribing}
          style={{ justifyContent: "center" }}
        >
          {pending ? "Pišem osnutek …" : "Ustvari osnutek"}
        </button>
      </div>
    </form>
  );
}
