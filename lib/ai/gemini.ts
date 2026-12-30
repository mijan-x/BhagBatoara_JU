import "server-only";

const TIMEOUT_MS = 20_000;

export const isGeminiConfigured = () =>
  Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL);

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

/**
 * Asks Gemini and gives its text. Throws on any problem, so every caller needs
 * a fallback. Never send a price, a minimum or a final value.
 */
export async function askGemini(instructions: string, parts: Part[], schema?: object): Promise<string> {
  if (!isGeminiConfigured()) throw new Error("Gemini is not set up");
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL!)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        system_instruction: { parts: [{ text: instructions }] },
        contents: [{ role: "user", parts }],
        ...(schema && {
          generationConfig: { responseFormat: { text: { mimeType: "application/json", schema } } },
        }),
      }),
    },
  );
  if (!response.ok) throw new Error(`Gemini answered ${response.status}`);
  const answer = await response.json();
  const texts: unknown[] = (answer?.candidates?.[0]?.content?.parts ?? [])
    .filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: unknown }) => part.text);
  const text = texts.filter((t) => typeof t === "string").join("").trim();
  if (!text) throw new Error("Gemini gave no text");
  return text;
}
