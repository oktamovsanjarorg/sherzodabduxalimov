/** Klasslarni birlashtiradi: boʻsh va false qiymatlar tashlanadi */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** Klaviatura bilan yurganda koʻrinadigan halqa (hamma bosiladigan element uchun bir xil) */
export const FOCUS = "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand-ink";
