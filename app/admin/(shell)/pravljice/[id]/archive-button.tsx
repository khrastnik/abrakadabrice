"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { archiveAction } from "../../../studio/[id]/actions";

export function ArchiveButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btnd"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Umaknem epizodo iz knjižnice? Posnetek ostane shranjen.")) return;
        start(async () => {
          await archiveAction(id);
          router.refresh();
        });
      }}
    >
      Umakni iz knjižnice
    </button>
  );
}
