import type { DivisionRow } from "@/lib/ai/template";

const START = String.raw`(?<![\p{L}\p{M}\p{N}])`;
const END = String.raw`(?![\p{L}\p{M}\p{N}])`;
const word = (...words: string[]) => new RegExp(`${START}(?:${words.join("|")})${END}`.normalize("NFC"), "u");

const PAYS = word("দেবেন", "দিবেন", "দেবে", "দিবে", "দিচ্ছেন", "দিতে", "পরিশোধ").source;
const GETS = word("পাবেন", "পাবে", "পাচ্ছেন", "পান").source;
const DIRECTION = new RegExp(`(?<pays>${PAYS})|(?<gets>${GETS})`, "gu");
const MUST_PAY = word("দিতে");
const TO_THEM = word("তাকে", "তাঁকে");
const THEY = word("তিনি", "তাকে", "তাঁকে");
const OTHERS = word("অন্যরা", "বাকিরা", "সবাই", "সকলে", "প্রত্যেকে", "উভয়ে", "দুজনে", "দুজনেই");
const NOT = word("না", "নয়", "নেই");
const TOTAL = word("মোট");
/** Amounts we cannot compare, such as "১৫ লাখ" or "অর্ধেক". */
const VAGUE = new RegExp(
  `${START}(?:লাখ|লক্ষ|কোটি|হাজার|শত|শতাংশ|অর্ধেক|দ্বিগুণ|তিনগুণ|প্রায়)`.normalize("NFC"), "u");
const NEXT_PART = new RegExp(`,(?!\\p{N})|[;:]|${word("এবং", "আর", "ও", "তবে", "তাই", "কিন্তু", "কারণ").source}`, "u");
const NUMBER = /\p{N}(?:[\p{N}.,/]*\p{N})?/gu;

// While checking, each heir's name is one private character and items are another.
const HEIR = 0xe000;
const ITEM = "\uf000";
const ANY_HEIR = /[\ue000-\ue0ff]/gu;

function readAmount(text: string) {
  const digits = text.replace(/,/g, "")
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - "০".charCodeAt(0)));
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** Hides names, so that a digit, comma or "ও" inside one is not misread. */
function hideNames(text: string, rows: DivisionRow[]) {
  const symbol = new Map<string, string>();
  for (const item of rows.flatMap((r) => r.items)) symbol.set(item.trim().normalize("NFC"), ITEM);
  rows.forEach((r, i) => symbol.set(r.name.trim().normalize("NFC"), String.fromCharCode(HEIR + i)));
  const names = [...symbol.keys()].sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&"));
  // A name may carry an ending, as in রহিমার or রহিমাকে.
  const pattern = new RegExp(`${START}(${names.join("|")})(?=(?:র|ের|এর|কে|তে|য়|ই|ও)*${END})`.normalize("NFC"), "gu");
  return text.normalize("NFC").replace(/\p{Co}/gu, "").replace(pattern, (name) => symbol.get(name)!);
}

/**
 * True when every number in a Bangla explanation is the saved cash of the heir
 * it is written about, with paying and receiving the right way round, or the
 * saved total. When it is unsure it says false, so that the fixed explanation
 * is shown instead. It checks numbers only, not who gets which item.
 */
export function numbersMatch(text: string, rows: DivisionRow[]): boolean {
  const total = rows.reduce((sum, { cash }) => sum + Math.max(cash, 0), 0);
  const hidden = hideNames(text, rows);
  if (VAGUE.test(hidden)) return false;

  let lastNamed: DivisionRow | undefined; // whom "তিনি" means in a later sentence
  for (const sentence of hidden.split(/[।!?\n]|\.(?!\p{N})/u)) {
    let heir: DivisionRow | undefined; // whom this part is about
    let direction: "pays" | "gets" | undefined;
    let nameAlone = false; // a name with nothing said about it yet, as in "রহিমা ও সালমা দেবেন"
    let together = false;
    for (const part of sentence.split(NEXT_PART)) {
      const heirs = [...part.matchAll(ANY_HEIR)];
      const directions = [...part.matchAll(DIRECTION)];
      const numbers = [...part.matchAll(NUMBER)];
      if (heirs.length > 0) {
        together = nameAlone;
        heir = lastNamed = rows[heirs[0][0].charCodeAt(0) - HEIR];
        direction = undefined;
        nameAlone = directions.length === 0 && numbers.length === 0 && !part.includes(ITEM);
      } else if (!heir && THEY.test(part)) {
        heir = lastNamed;
      }
      if (numbers.length > 0) {
        const amount = numbers.length === 1 ? readAmount(numbers[0][0]) : null;
        if (amount === null || together || NOT.test(part) || OTHERS.test(part)) return false;

        const isTotal = TOTAL.test(part) && heirs.length === 0 && directions.length === 0;
        if (isTotal) {
          if (amount !== total) return false;
          continue;
        }
        // "রহিমাকে দিতে হবে" means she pays, but "রহিমাকে দেবেন" means she is paid.
        const isTold = TO_THEM.test(part) || /[\ue000-\ue0ff]কে/u.test(part);
        const isSource = /[\ue000-\ue0ff]\S*\s+(?:কাছ|থেকে|জন্য)/u.test(part);
        if (heirs.length > 1 || directions.length > 1 || isSource || (isTold && !MUST_PAY.test(part))) {
          return false;
        }
        const found = directions[0]?.groups;
        const way = found ? (found.pays ? "pays" : "gets") : direction;
        const expected = way === "pays" ? -amount : amount;
        if (!heir || !way || heir.cash !== expected) return false;
      }
      const last = directions.at(-1)?.groups;
      if (last) direction = last.pays ? "pays" : "gets";
    }
  }
  return true;
}
