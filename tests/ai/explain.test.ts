import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { explainWithGemini, itemsMatch, type ExplainRow } from "@/lib/ai/explain";

vi.mock("server-only", () => ({}));

const rows: ExplainRow[] = [
  { name: "রহিমা", relation: "wife", items: ["বসতভিটা"], cash: -1_539_375 },
  { name: "করিম", relation: "son", items: ["ধানিজমি ক", "ধানিজমি খ"], cash: 1_539_375 },
  { name: "সালমা", relation: "daughter", items: [], cash: 0 },
];
const GOOD = [
  "স্ত্রী ক পাবেন বসতভিটা এবং নগদ দেবেন ১৫,৩৯,৩৭৫ টাকা।",
  "ছেলে খ পাবেন ধানিজমি ক ও ধানিজমি খ এবং নগদ পাবেন ১৫,৩৯,৩৭৫ টাকা।",
  "মেয়ে গ কোনো সম্পত্তি বা নগদ পাবেন না।",
];
const gemini = vi.fn();
const says = (text: string) => gemini.mockImplementation(async () =>
  Response.json({ candidates: [{ content: { parts: [{ text }] } }] }));

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "secret-key");
  vi.stubEnv("GEMINI_MODEL", "test-model");
  vi.stubGlobal("fetch", gemini);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  gemini.mockReset();
});

describe("Gemini's explanation", () => {
  it("puts the people's names back", async () => {
    says(GOOD.join(" "));
    expect(await explainWithGemini(rows)).toBe(GOOD.join(" ")
      .replace("স্ত্রী ক", "রহিমা").replace("ছেলে খ", "করিম").replace("মেয়ে গ", "সালমা"));
  });

  it("sends relations, items and cash, but no names, and keeps the key out of the address", async () => {
    says(GOOD.join(" "));
    await explainWithGemini(rows);
    const [url, init] = gemini.mock.calls[0];
    expect(url).not.toContain("secret-key");
    for (const { name } of rows) expect(init.body).not.toContain(name);
    expect(init.body).toContain("১৫,৩৯,৩৭৫");
  });

  it.each([
    ["a wrong amount", GOOD.join(" ").replace("১৫,৩৯,৩৭৫", "১৫,৩৯,৩৭৬")],
    ["paying and receiving swapped", GOOD.join(" ").replace("নগদ দেবেন", "নগদ পাবেন")],
    ["the items swapped", GOOD.join(" ").replace("বসতভিটা", "ধানিজমি ক")],
    ["a missing item", GOOD.join(" ").replace("ধানিজমি ক ও ", "")],
    ["a missing person", GOOD.slice(0, 2).join(" ")],
    ["missing cash", GOOD.join(" ").replace(" এবং নগদ দেবেন ১৫,৩৯,৩৭৫ টাকা", "")],
    ["advice", `${GOOD.join(" ")} এই ভাগটি সবচেয়ে ভালো, মেনে নিন।`],
    ["very long text", GOOD.join(" ") + "।".repeat(2000)],
  ])("refuses %s", async (_name, text) => {
    says(text);
    await expect(explainWithGemini(rows)).rejects.toThrow();
  });

  it("refuses items that share a name, because they cannot be told apart", () => {
    expect(itemsMatch("ক পাবেন জমি। খ পাবেন জমি।", [
      { name: "ক", items: ["জমি"], cash: 0 }, { name: "খ", items: ["জমি"], cash: 0 },
    ])).toBe(false);
  });

  it("fails without a key, after an error and after an empty answer", async () => {
    gemini.mockImplementation(async () => new Response("no", { status: 429 }));
    await expect(explainWithGemini(rows)).rejects.toThrow("429");
    gemini.mockImplementation(async () => Response.json({ candidates: [] }));
    await expect(explainWithGemini(rows)).rejects.toThrow("no text");
    gemini.mockClear();
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(explainWithGemini(rows)).rejects.toThrow("not set up");
    expect(gemini).not.toHaveBeenCalled();
  });
});
