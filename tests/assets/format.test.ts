import { describe, expect, it } from "vitest";
import { areaText, formatArea, readArea } from "@/app/cases/[caseId]/assets/format";

describe("area in decimals", () => {
  it.each([["১২", 12], ["৮.৫", 8.5], [" 8.25 ", 8.25], ["০.০০০১", 0.0001]])("reads %s", (text, area) => {
    expect(readArea(text)).toBe(area);
  });
  it.each(["", "০", "-৫", "৫ কাঠা", "১.২৩৪৫৬", "১,০০০", "৮.", "1e3"])("does not guess from “%s”", (text) => {
    expect(readArea(text)).toBeNull();
  });
  it("shows an area and puts it back in the box unchanged", () => {
    expect(formatArea(8.5)).toBe("৮.৫ শতাংশ");
    for (const area of [12, 8.5, 1234.5678]) expect(readArea(areaText(area))).toBe(area);
  });
});
