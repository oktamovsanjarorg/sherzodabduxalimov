// Interfeys matnida oʻ, gʻ (U+02BB) va tutuq belgisi ʼ (U+02BC): docs/redesign/DESIGN.md «Yozuv».
// Qoida packages/shared/src/uz.ts dagi uz() bilan bir xil (tengligi uz.test.ts da tekshiriladi).

const OKINA = "\u02BB";
const TUTUQ = "\u02BC";
// Apostrof o'rnida yoziladigan belgilar: ' ’ ‘ va o'rni almashgan ʼ ʻ
const AFTER_OG = /(?<=[oOgG])['\u2019\u2018\u02BC](?=\p{L})/gu;
// So'z oxiridagi gʻ: mablagʻ, yorugʻ, togʻ… (ro'yxat bilan: 'katalog' kabi qo'shtirnoq ichidagi so'zga tegmaslik uchun)
const FINAL_G = /(?<=(?<!\p{L})(?:mabla|yoru|to|bo|so|yo|cho|qishlo|bulo|chiro|uru|ulu|tu|ti)g)['\u2019\u2018\u02BC](?!\p{L})/giu;
const BETWEEN = /(?<=\p{L})(?<![oOgG])['\u2019\u2018\u02BB](?=\p{L})/gu;

/** o' -> oʻ, g' -> gʻ, a'lo -> aʼlo. Faqat harflar orasidagi belgi: qo'shtirnoq o'rnidagi 'so'z' ga tegmaydi */
export function uzText(s) {
  return s.replace(AFTER_OG, OKINA).replace(FINAL_G, OKINA).replace(BETWEEN, TUTUQ);
}

const MESSAGE = "Interfeys matnida oʻ, gʻ (ʻ) va tutuq belgisi (ʼ) yoziladi: `eslint --fix` tuzatadi.";

/** Qo'shtirnoq turini saqlab, manba matnini tuzatadi (qochirilgan \' ham) */
function fixRaw(raw) {
  return uzText(raw.replace(/\\'/g, "'"));
}

/** @type {import("eslint").Rule.RuleModule} */
export const rule = {
  meta: {
    type: "suggestion",
    fixable: "code",
    schema: [],
    messages: { wrong: MESSAGE },
    docs: { description: "Interfeys matnida oʻ, gʻ va ʼ to'g'ri belgi bilan" },
  },
  create(context) {
    const src = context.sourceCode;
    const check = (node, value) => {
      if (typeof value !== "string" || uzText(value) === value) return;
      context.report({
        node,
        messageId: "wrong",
        fix(fixer) {
          const raw = src.getText(node);
          // 'o\'quvchi' kabi bitta tirnoqli satr: ichidagi ' tuzatilgach, chetidagilar joyida qoladi
          const inner = fixRaw(raw.slice(1, -1));
          return fixer.replaceText(node, node.type === "JSXText" ? fixRaw(raw) : raw[0] + inner + raw.at(-1));
        },
      });
    };
    return {
      Literal(node) {
        if (node.parent.type === "ImportDeclaration" || node.parent.type === "ExportNamedDeclaration") return;
        check(node, node.value);
      },
      TemplateElement(node) {
        if (uzText(node.value.cooked ?? "") === node.value.cooked) return;
        context.report({
          node,
          messageId: "wrong",
          fix: (fixer) => {
            // TemplateElement oralig'i ` va ${ } belgilarini ham oladi: faqat matn qismini almashtiramiz
            const raw = src.getText(node);
            return fixer.replaceText(node, uzText(raw));
          },
        });
      },
      JSXText(node) {
        check(node, node.value);
      },
    };
  },
};

export default { rules: { "uz-text": rule } };
