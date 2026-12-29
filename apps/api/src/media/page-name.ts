import { randomBytes } from "node:crypto";

/** Yuklangan varaq fayli nomi. Ikki telefondan bir vaqtda kelgan rasmlar bir-birining ustidan yozilmasin */
export const pageName = () => `${Date.now()}-${randomBytes(4).toString("hex")}`;
