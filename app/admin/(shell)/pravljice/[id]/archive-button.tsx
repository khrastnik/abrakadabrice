"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { archiveAction } from "../../../studio/[id]/actions";

export function ArchiveButton({ id, published }: { id: string; published: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btnd"
      disabled={pending}
      onClick={() => {
        if (
          !window.confirm(
            published
              ? "Umaknem epizodo iz knjižnice? Posnetek ostane shranjen."
              : "Zavržem osnutek? Ostane med umaknjenimi epizodami.",
          )
        )
          return;
        start(async () => {
          await archiveAction(id);
          router.refresh();
        });
      }}
    >
      {published ? "Umakni iz knjižnice" : "Zavrzi osnutek"}
    </button>
  );
}
