"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listPending, removePending, uploadTake, type PendingTake } from "./pending-takes";

const RETRY_MS = 8000;

/**
 * Nalaganje shranjenih posnetkov eno za drugim (IndexedDB → strežnik). Ob izpadu omrežja poskuša
 * znova samodejno; posnetek ostane v brskalniku, dokler ga strežnik ne potrdi.
 */
export function useUploadQueue(
  episodeId: string,
  onUploaded: (pending: PendingTake, takeId: string) => void,
) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  const timer = useRef<number | null>(null);
  const alive = useRef(true);
  const cb = useRef(onUploaded);
  cb.current = onUploaded;

  const flush = useCallback((): Promise<boolean> => {
    if (running.current) {
      again.current = true;
      return running.current;
    }
    if (timer.current) window.clearTimeout(timer.current);

    const drain = async (): Promise<boolean> => {
      do {
        again.current = false;
        for (const [key, t] of await listPending(episodeId)) {
          if (alive.current) setUploading(true);
          const r = await uploadTake(t);
          if (!r.ok) {
            if (!alive.current) return false;
            setError(r.error);
            if (r.retry) timer.current = window.setTimeout(() => void flush(), RETRY_MS);
            return false;
          }
          await removePending(key);
          cb.current(t, r.take.id);
        }
      } while (again.current);
      if (alive.current) setError(null);
      return true;
    };

    // Zaklep velja za vse zavihke in strani, zato se isti posnetek ne naloži dvakrat.
    const run: Promise<boolean> = navigator.locks
      .request(`abk-upload:${episodeId}`, drain)
      .then((ok) => ok)
      .catch(() => {
        if (alive.current) setError("Posnetkov v brskalniku ni mogoče prebrati.");
        return false;
      })
      .finally(() => {
        running.current = null;
        if (alive.current) setUploading(false);
      });
    running.current = run;
    return run;
  }, [episodeId]);

  useEffect(() => {
    alive.current = true;
    void flush();
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      alive.current = false;
      if (timer.current) window.clearTimeout(timer.current);
      window.removeEventListener("online", onOnline);
    };
  }, [flush]);

  return { uploading, error, flush };
}
