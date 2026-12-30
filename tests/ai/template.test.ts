import { describe, expect, it } from "vitest";
import { explainDivision } from "@/lib/ai/template";
import { demoExpected } from "../fixtures/demo-family";

const NAMES: Record<string, string> =
  { widow: "বিধবা", son_1: "বড় ছেলে", son_2: "ছোট ছেলে", daughter: "মেয়ে" };
const ITEMS: Record<string, string> = {
  homestead: "বসতভিটা", road_plot: "রাস্তার পাশের জমি", pond: "পুকুর",
  paddy_a: "ধানিজমি ক", paddy_b: "ধানিজমি খ", shop: "দোকান",
};
const rowsOf = ({ allocation, cash }: (typeof demoExpected)["highestValue"]) =>
  Object.keys(NAMES).map((heir) => ({
    name: NAMES[heir],
    items: Object.keys(ITEMS).filter((item) => allocation[item] === heir).map((item) => ITEMS[item]),
    cash: cash[heir],
  }));

describe("the fixed Bangla explanation", () => {
  it("explains option A of the demo family", () => {
    expect(explainDivision(rowsOf(demoExpected.highestValue))).toBe(
      "বিধবা পাবেন বসতভিটা এবং অন্যদের দেবেন ১৫,৩৯,৩৭৫ টাকা। " +
      "বড় ছেলে পাবেন রাস্তার পাশের জমি এবং অন্যদের কাছ থেকে পাবেন ১৮,৬৯,৭৫০ টাকা। " +
      "ছোট ছেলে পাবেন ধানিজমি ক ও ধানিজমি খ এবং অন্যদের কাছ থেকে পাবেন ১৯,৩৯,৭৫০ টাকা। " +
      "মেয়ে পাবেন পুকুর ও দোকান এবং অন্যদের দেবেন ২২,৭০,১২৫ টাকা। " +
      "এই ভাগে মোট নগদ লেনদেন ৩৮,০৯,৫০০ টাকা।");
  });

  it("explains option B of the demo family", () => {
    const text = explainDivision(rowsOf(demoExpected.leastCash));
    expect(text).toContain("বড় ছেলে পাবেন রাস্তার পাশের জমি ও পুকুর এবং অন্যদের দেবেন ৪,৭০,২৫০ টাকা।");
    expect(text).toContain("মোট নগদ লেনদেন ৫,১০,৩৭৫ টাকা।");
  });

  it("handles no items, no cash and three items", () => {
    expect(explainDivision([
      { name: "ক", items: [], cash: 500 },
      { name: "খ", items: ["১", "২", "৩"], cash: -500 },
      { name: "গ", items: ["৪"], cash: 0 },
      { name: "ঘ", items: [], cash: 0 },
    ])).toBe(
      "ক কোনো সম্পত্তি পাবেন না, তবে অন্যদের কাছ থেকে পাবেন ৫০০ টাকা। " +
      "খ পাবেন ১, ২ ও ৩ এবং অন্যদের দেবেন ৫০০ টাকা। " +
      "গ পাবেন ৪, কোনো নগদ লেনদেন ছাড়া। " +
      "ঘ কোনো সম্পত্তি বা নগদ টাকা পাবেন না। " +
      "এই ভাগে মোট নগদ লেনদেন ৫০০ টাকা।");
    expect(explainDivision([{ name: "ক", items: ["১"], cash: 0 }]))
      .toBe("ক পাবেন ১, কোনো নগদ লেনদেন ছাড়া। এই ভাগে কোনো নগদ লেনদেন নেই।");
  });
});
