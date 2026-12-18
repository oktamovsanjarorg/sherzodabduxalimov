import { createContext, useContext } from "react";

/**
 * Sahifa pastki menyuli karkas ichida (tab sifatida) ochilganmi. Eski sahifalar (Esselarim, Statistika, Davomatim)
 * redesign'gacha shu belgi bilan "orqaga" tugmasini yashiradi va pastki menyuga joy qoldiradi.
 */
export const TabContext = createContext(false);
export const useInTab = () => useContext(TabContext);
