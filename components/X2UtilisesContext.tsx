"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { X2Utilises } from "@/lib/x2-utilises";

// x2 du mois déjà posés (compte|mois → date), fournis par la page (lireX2Utilises). Sans fournisseur : rien n'est masqué,
// le serveur refuse de toute façon un deuxième x2 dans le mois.
const Contexte = createContext<X2Utilises>({});

export function X2UtilisesProvider({ value, children }: { value: X2Utilises; children: ReactNode }) {
  return <Contexte.Provider value={value}>{children}</Contexte.Provider>;
}

export function useX2Utilises(): X2Utilises {
  return useContext(Contexte);
}
