import { describe, expect, it } from "vitest";
import { explainDivision, type DivisionRow } from "@/lib/ai/template";
import type { Division } from "@/lib/contracts";
import { numbersMatch } from "@/lib/solver/check-numbers";
import { demoExpected } from "../fixtures/demo-family";
import { roundTwoExpected } from "../fixtures/demo-round-two";

const HEIRS = { widow: "রহিমা", son_1: "বড় ছেলে", son_2: "ছোট ছেলে", daughter: "সালমা" };
const ITEMS = {
  homestead: "বসতভিটা", road_plot: "রাস্তার পাশের জমি", pond: "পুকুর",
  paddy_a: "ধানিজমি ক", paddy_b: "ধানিজমি খ", shop: "দোকান",
};
const rowsOf = (division: Division): DivisionRow[] => Object.entries(HEIRS).map(([id, name]) => ({
  name,
  items: Object.entries(ITEMS).filter(([item]) => division.allocation[item] === id).map(([, n]) => n),
  cash: division.cash[id],
}));

// রহিমা pays 15,39,375. বড় ছেলে gets 18,69,750. ছোট ছেলে gets 19,39,750. সালমা pays 22,70,125.
const rows = rowsOf(demoExpected.highestValue);
const check = (text: string) => numbersMatch(text, rows);

describe("explanations that match the saved result", () => {
  it("accepts the fixed explanation for every demo option", () => {
    for (const { highestValue, leastCash } of [demoExpected, roundTwoExpected]) {
      for (const division of [highestValue, leastCash]) {
        expect(numbersMatch(explainDivision(rowsOf(division)), rowsOf(division))).toBe(true);
      }
    }
  });

  it.each([
    "রহিমা বসতভিটা পাবেন এবং ১৫,৩৯,৩৭৫ টাকা দেবেন।",
    "রহিমা পাবেন বসতভিটা। তিনি নগদ ১৫,৩৯,৩৭৫ টাকা দেবেন।",
    "রহিমাকে ১৫,৩৯,৩৭৫ টাকা দিতে হবে, আর বড় ছেলে পাবেন ১৮,৬৯,৭৫০ টাকা।",
    "রহিমার ভাগে পড়েছে বসতভিটা, তাই তাঁকে ১৫,৩৯,৩৭৫ টাকা দিতে হবে।",
    "রহিমা দেবেন 15,39,375 টাকা। সালমা দেবেন ২২৭০১২৫ টাকা।",
    "বড় ছেলে রাস্তার পাশের জমি এবং ১৮,৬৯,৭৫০ টাকা পাবেন।",
    "সব মিলিয়ে মোট নগদ লেনদেন ৩৮,০৯,৫০০ টাকা।",
    "রহিমা বসতভিটা পাবেন, কারণ তাঁর কাছে এর দাম সবচেয়ে বেশি।", // no number at all
  ])("accepts: %s", (text) => expect(check(text)).toBe(true));

  it("does not mix up the two ways to write য় and ড়", () => {
    const one = [{ name: "মে\u09DFে", items: [], cash: 5 }, { name: "ক", items: [], cash: -5 }];
    expect(numbersMatch("মে\u09AF\u09BCে পাবেন ৫ টাকা।", one)).toBe(true);
  });

  it("allows numbers that belong to a name", () => {
    const named = [
      { name: "ছেলে ১", items: ["দাগ ১২৩", "জমি ও পুকুর"], cash: -500 },
      { name: "ছেলে ২", items: [], cash: 500 },
    ];
    expect(numbersMatch(explainDivision(named), named)).toBe(true);
    expect(numbersMatch("ছেলে ২ পাবেন দাগ ১২৪।", named)).toBe(false);
    expect(numbersMatch("ছেলে ৩ পাবেন ৫০০ টাকা।", named)).toBe(false);
  });
});

describe("explanations that do not", () => {
  it.each([
    ["a wrong digit", "রহিমা দেবেন ১৫,৩৯,৩৭৬ টাকা।"],
    ["a rounded amount", "রহিমা দেবেন প্রায় ১৫,৪০,০০০ টাকা।"],
    ["an amount in lakh", "রহিমা দেবেন ১৫.৩৯ লাখ টাকা।"],
    ["an amount in words", "রহিমা দেবেন পনেরো লাখ টাকা।"],
    ["another heir's amount", "রহিমা দেবেন ২২,৭০,১২৫ টাকা।"],
    ["two amounts swapped", "বড় ছেলে পাবেন ১৯,৩৯,৭৫০ টাকা। ছোট ছেলে পাবেন ১৮,৬৯,৭৫০ টাকা।"],
    ["paying and receiving swapped", "রহিমা পাবেন ১৫,৩৯,৩৭৫ টাকা।"],
    ["paying and receiving swapped after an item", "রহিমা বসতভিটা পাবেন, আর ১৫,৩৯,৩৭৫ টাকা পাবেন।"],
    ["receiving written as others paying", "অন্যরা রহিমাকে ১৫,৩৯,৩৭৫ টাকা দেবেন।"],
    ["receiving written as others paying, with a pronoun", "রহিমা পাবেন বসতভিটা। অন্যরা তাঁকে ১৫,৩৯,৩৭৫ টাকা দেবেন।"],
    ["paying written as others receiving", "অন্যরা বড় ছেলের কাছ থেকে ১৮,৬৯,৭৫০ টাকা পাবেন।"],
    ["a payment from one heir to another", "রহিমা বড় ছেলেকে ১৫,৩৯,৩৭৫ টাকা দেবেন।"],
    ["a denial", "রহিমা ১৫,৩৯,৩৭৫ টাকা দেবেন না।"],
    ["the total as one heir's cash", "রহিমা মোট ৩৮,০৯,৫০০ টাকা দেবেন।"],
    ["a wrong total", "মোট নগদ লেনদেন ৩৮,০৯,৫০১ টাকা।"],
    ["an amount for nobody", "১৫,৩৯,৩৭৫ টাকা দিতে হবে।"],
    ["an amount for someone unknown", "করিম দেবেন ১৫,৩৯,৩৭৫ টাকা।"],
    ["an amount with no direction", "রহিমা: ১৫,৩৯,৩৭৫ টাকা।"],
    ["a share", "রহিমার অংশ ১/৮।"],
    ["a percentage in words", "রহিমা পাবেন সম্পত্তির বারো শতাংশ।"],
    ["a private value", "রহিমার কাছে বসতভিটার দাম ৩৬,০০,০০০ টাকা।"],
    ["digits of another script", "রহিমা দেবেন १५३९३७५ টাকা।"],
    ["a decimal", "রহিমা দেবেন ১৫,৩৯,৩৭৫.৫০ টাকা।"],
    ["two heirs paying one amount", "বড় ছেলে ও রহিমা ১৫,৩৯,৩৭৫ টাকা দেবেন।"],
    ["three heirs paying one amount", "বড় ছেলে, সালমা ও রহিমা ১৫,৩৯,৩৭৫ টাকা করে দেবেন।"],
    ["an heir and the others paying", "রহিমা ও অন্যরা ১৫,৩৯,৩৭৫ টাকা দেবেন।"],
    ["someone unknown after a known heir", "রহিমা পাবেন বসতভিটা। করিম দেবেন ১৫,৩৯,৩৭৫ টাকা।"],
    ["a denial with the other form of য়", "রহিমা দেবেন ১৫,৩৯,৩৭৫ টাকা ন\u09DF।"],
    ["one good amount and one bad", "রহিমা দেবেন ১৫,৩৯,৩৭৫ টাকা। সালমা দেবেন ২২,৭০,০০০ টাকা।"],
  ])("refuses %s", (_name, text) => expect(check(text)).toBe(false));

  it("catches any two amounts swapped, and any payment turned around", () => {
    for (const { highestValue, leastCash } of [demoExpected, roundTwoExpected]) {
      for (const real of [rowsOf(highestValue), rowsOf(leastCash)]) {
        for (let i = 0; i < 4; i++) {
          const turned = real.map((r, k) => (k === i ? { ...r, cash: -r.cash } : r));
          expect(numbersMatch(explainDivision(turned), real)).toBe(false);
          for (let j = i + 1; j < 4; j++) {
            const swapped = real.map((r, k) => ({ ...r, cash: real[k === i ? j : k === j ? i : k].cash }));
            expect(numbersMatch(explainDivision(swapped), real)).toBe(false);
          }
        }
      }
    }
  });

  it("catches any single digit changed in the fixed explanation", () => {
    const text = explainDivision(rows);
    let changed = 0;
    for (const { index, 0: digit } of text.matchAll(/[০-৯]/g)) {
      const other = digit === "৯" ? "৮" : String.fromCharCode(digit.charCodeAt(0) + 1);
      expect(check(text.slice(0, index) + other + text.slice(index + 1))).toBe(false);
      changed++;
    }
    expect(changed).toBe(35);
  });
});
