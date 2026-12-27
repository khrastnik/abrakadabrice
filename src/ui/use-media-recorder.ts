"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Preprost snemalnik za narek in zvočne komentarje (MediaRecorder, webm/opus). */
export function useMediaRecorder(maxSeconds: number, onLimit: (blob: Blob) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);
  const raf = useRef<number | null>(null);
  const resolveStop = useRef<((b: Blob) => void) | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  /** Ob omejitvi se snemanje ustavi samo; posneto dobi klicatelj, da se ne izgubi. */
  const limit = useRef(onLimit);
  limit.current = onLimit;

  const cleanup = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    if (raf.current) cancelAnimationFrame(raf.current);
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    void ctx.current?.close();
    ctx.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    setError(null);
    setWaiting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setWaiting(false);
      if (stream.getAudioTracks()[0]?.muted) {
        stream.getTracks().forEach((t) => t.stop());
        setError(DEAD_MIC_HINT);
        return;
      }
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "";
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        cleanup();
        setRecording(false);
        const resolve = resolveStop.current;
        resolveStop.current = null;
        if (resolve) resolve(blob);
        else limit.current(blob);
      };
      r.start(250);
      rec.current = r;
      setSeconds(0);
      setRecording(true);
      const startedAt = Date.now();
      timer.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedAt) / 1000);
        setSeconds(s);
        if (s >= maxSeconds && r.state !== "inactive") r.stop();
      }, 250);
      ctx.current = new AudioContext();
      const an = ctx.current.createAnalyser();
      an.fftSize = 512;
      ctx.current.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      const tick = () => {
        an.getFloatTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v));
        setLevel(peak);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      setWaiting(false);
      setError(micErrorMessage(e));
    }
  }, [cleanup, maxSeconds]);

  const stop = useCallback(
    () =>
      new Promise<Blob>((resolve) => {
        resolveStop.current = resolve;
        if (rec.current && rec.current.state !== "inactive") rec.current.stop();
      }),
    [],
  );

  return { recording, seconds, maxSeconds, level, error, waiting, start, stop };
}

export const fmtTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export const MIC_WAITING_HINT =
  "Čakam na dovoljenje za mikrofon: v brskalniku klikni »Dovoli« ob naslovni vrstici.";

export function micErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Dostop do mikrofona je zavrnjen. Klikni ključavnico ob naslovu strani → Mikrofon → Dovoli in osveži stran.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Mikrofon ni najden. Priklopi mikrofon ali izberi drugega.";
  }
  if (name === "NotReadableError")
    return "Mikrofon uporablja druga aplikacija. Zapri jo in poskusi znova.";
  return "Mikrofon ni dosegljiv.";
}

/** Pod tem pragom je signal digitalna tišina (izklopljen ali utišan mikrofon). */
export const SILENT_PEAK_DB = -100;

export const DEAD_MIC_HINT =
  "Mikrofon ne pošilja zvoka – Windows ali prenosnik ga je utišal. Preveri: 1) tipko za izklop mikrofona na prenosniku (ikona mikrofona, pogosto F4 ali F8), 2) Nastavitve Windows → Zasebnost in varnost → Mikrofon: vklopljen dostop, tudi za namizne aplikacije, 3) Nastavitve → Sistem → Zvok → Vhod: izbran pravi mikrofon, glasnost ni 0. Nato osveži stran.";
