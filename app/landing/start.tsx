"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** Isti pogoj kot v landing.css: miška ali velik zaslon na dotik (tablica) dobi QR kodo. */
const QR_SCREEN = "(pointer: fine), (min-width: 700px) and (min-height: 600px)";

/**
 * Povezava, ki na telefonu odpre WhatsApp, drugje pa okno s QR kodo.
 * Brez JavaScripta ostane navadna povezava do WhatsAppa.
 */
export function StartLink({
  href,
  qr,
  title,
  label,
  className,
  children,
}: {
  href: string;
  qr: ReactNode;
  title: string;
  /** Ime za bralnik zaslona, kadar vidno besedilo ne pove dovolj. */
  label?: string;
  className: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  return (
    <>
      <a
        className={className}
        href={href}
        aria-label={label}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || !window.matchMedia(QR_SCREEN).matches) return;
          e.preventDefault();
          dialog.current?.showModal();
        }}
      >
        {children}
      </a>
      <dialog
        ref={dialog}
        className="lp-dialog"
        aria-labelledby={heading}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="lp-dialog-in">
          <h2 id={heading}>{title}</h2>
          <p>Kodo skeniraj s kamero telefona. Odpre se WhatsApp z že napisanim pozdravom.</p>
          <div className="lp-qr">{qr}</div>
          <a href={href} target="_blank" rel="noreferrer">
            Odpri WhatsApp na tej napravi
          </a>
          <button type="button" onClick={() => dialog.current?.close()}>
            Zapri
          </button>
        </div>
      </dialog>
    </>
  );
}

/** Gumb na dnu telefona; viden, ko na zaslonu ni nobenega glavnega gumba (`data-start`). */
export function StickyStart({ href, children }: { href: string; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const visible = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visible.add(e.target);
        else visible.delete(e.target);
      }
      setShown(visible.size === 0);
    });
    document.querySelectorAll("[data-start]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return (
    <div className="lp-sticky" data-shown={shown} inert={!shown}>
      <a className="lp-pill" href={href}>
        {children}
      </a>
    </div>
  );
}
