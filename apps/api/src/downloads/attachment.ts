/** Content-Disposition: oddiy nom (eski brauzerlar) + UTF-8 nom (RFC 5987) */
export const attachment = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;
