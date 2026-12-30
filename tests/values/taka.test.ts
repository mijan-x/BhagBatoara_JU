import { describe, expect, it } from "vitest";
import { readTaka, takaInWords } from "@/app/cases/[caseId]/values/taka";

describe("reading taka", () => {
  it.each([
    ["1500000", 1_500_000], ["১৫,০০,০০০", 1_500_000], [" 15,00,000 ", 1_500_000], ["0", 0],
    ["1000000000000", 1_000_000_000_000],
  ])("reads %s", (text, amount) => expect(readTaka(text)).toBe(amount));

  it.each(["", "-5", "1.5", "১৫ লাখ", "abc", "1000000000001"])("refuses %j", (text) =>
    expect(readTaka(text)).toBeNull());
});

describe("taka in words", () => {
  it.each([
    [0, "শূন্য টাকা"], [500, "৫০০ টাকা"], [1_500_000, "১৫ লাখ টাকা"],
    [1_539_375, "১৫ লাখ ৩৯ হাজার ৩৭৫ টাকা"], [10_000_000, "১ কোটি টাকা"],
    [123_456_789, "১২ কোটি ৩৪ লাখ ৫৬ হাজার ৭৮৯ টাকা"],
  ])("%d", (amount, words) => expect(takaInWords(amount)).toBe(words));
});
