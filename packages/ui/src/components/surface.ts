import { createContext, useContext } from "react";

/**
 * Element qaysi yuzada turgani: sahifa foni, karta (yoki pastki oyna) yoki toʻq yashil blok.
 * Tugma, filtr va qidiruv shunga qarab rang tanlaydi (maketdagi `.card .chips`, `.hero .btn` qoidalari).
 */
export type Surface = "ground" | "paper" | "deep";
export const SurfaceContext = createContext<Surface>("ground");
export const useSurface = () => useContext(SurfaceContext);
