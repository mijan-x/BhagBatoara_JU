import { describe, expect, it } from "vitest";
import { formatFraction, formatNumber, formatPercent, readNumber } from "@/lib/shares/format";
import { ownResult } from "@/lib/shares/own-result";
import { demoExpected, demoInput } from "../fixtures/demo-family";

describe("an heir's own result", () => {
  it("works out the widow's Option A from her own values", () => {
    expect(ownResult({
      share: { num: 1, den: 8 },
      values: demoInput.values.widow,
      received: ["homestead"],
      cash: demoExpected.highestValue.cash.widow,
    })).toEqual({
      total: 12_000_000, minimum: 1_500_000, items: 3_600_000, cash: -1_539_375, final: 2_060_625,
    });
  });

  it("shows every heir at or above their minimum in both options", () => {
    for (const option of [demoExpected.highestValue, demoExpected.leastCash]) {
      for (const heir of demoInput.heirs) {
        const result = ownResult({
          share: { num: heir.shareNum, den: heir.shareDen },
          values: demoInput.values[heir.id],
          received: Object.keys(option.allocation).filter((a) => option.allocation[a] === heir.id),
          cash: option.cash[heir.id],
        });
        expect(result.final).toBeGreaterThanOrEqual(result.minimum);
      }
    }
  });

  it("drops the part of a taka from the minimum, as the solver does", () => {
    expect(ownResult({ share: { num: 1, den: 3 }, values: { a: 100 }, received: [], cash: 33 }))
      .toMatchObject({ minimum: 33, final: 33 });
  });
});

describe("Bangla numbers", () => {
  it("writes numbers the way people here read them", () => {
    expect(formatNumber(1_539_375)).toBe("১৫,৩৯,৩৭৫");
    expect(formatFraction({ num: 7, den: 40 })).toBe("৭/৪০");
    expect(formatPercent({ num: 7, den: 40 })).toBe("১৭.৫%");
    expect(formatPercent({ num: 1, den: 3 })).toBe("৩৩.৩৩%");
  });

  it("reads Bangla and English digits", () => {
    expect(readNumber("৪০")).toBe(40);
    expect(readNumber(" 40 ")).toBe(40);
    for (const wrong of ["", "4.5", "-4", "4a", "1e3"]) expect(readNumber(wrong)).toBeNull();
  });
});
