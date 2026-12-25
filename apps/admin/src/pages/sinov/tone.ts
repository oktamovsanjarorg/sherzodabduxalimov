/** Foiz belgisining rangi: 80 dan yashil, 60 dan koʻk, 40 dan sariq, pasti qizil */
export const tone = (p: number) => (p >= 80 ? "green" : p >= 60 ? "blue" : p >= 40 ? "amber" : "red");
