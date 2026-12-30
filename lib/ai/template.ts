import { formatTaka } from "@/lib/shares/format";

/** One heir's part of a division. It holds no private value. */
export type DivisionRow = {
  name: string;
  items: string[];
  /** Whole taka. Positive means the heir receives cash, negative means the heir pays. */
  cash: number;
};

/** "ক", "ক ও খ", "ক, খ ও গ" */
const list = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ও ${items.at(-1)}`;

function sentence({ name, items, cash }: DivisionRow) {
  const pays = `অন্যদের দেবেন ${formatTaka(-cash)}`;
  const gets = `অন্যদের কাছ থেকে পাবেন ${formatTaka(cash)}`;
  if (items.length === 0) {
    if (cash === 0) return `${name} কোনো সম্পত্তি বা নগদ টাকা পাবেন না।`;
    return `${name} কোনো সম্পত্তি পাবেন না, ${cash > 0 ? `তবে ${gets}` : `আর ${pays}`}।`;
  }
  const property = `${name} পাবেন ${list(items)}`;
  if (cash === 0) return `${property}, কোনো নগদ লেনদেন ছাড়া।`;
  return `${property} এবং ${cash > 0 ? gets : pays}।`;
}

/**
 * Explains a finished division in fixed Bangla sentences, one for each heir.
 * It is used whenever Gemini is off, fails or writes a wrong number.
 */
export function explainDivision(rows: DivisionRow[]) {
  const total = rows.reduce((sum, { cash }) => sum + Math.max(cash, 0), 0);
  const summary = total === 0
    ? "এই ভাগে কোনো নগদ লেনদেন নেই।"
    : `এই ভাগে মোট নগদ লেনদেন ${formatTaka(total)}।`;
  return [...rows.map(sentence), summary].join(" ");
}
