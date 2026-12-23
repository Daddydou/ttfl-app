"use client";

import { useEffect, useState } from "react";
import { avertissementCloture } from "@/app/cloture-actions";

// À poser dans toute feuille qui enregistre un pick : prévient quand la clôture est proche ou passée. Rien sinon.
export function AlerteCloture({ date }: { date: string }) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let actif = true;
    Promise.resolve()
      .then(() => avertissementCloture(date))
      .then((m) => { if (actif) setMessage(m); })
      .catch(() => {});
    return () => { actif = false; };
  }, [date]);
  if (!message) return null;
  return <p role="alert" className="mt-3 rounded-[10px] bg-quest/10 px-3 py-2 text-sm text-quest">{message}</p>;
}
