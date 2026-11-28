import { emptyState, fillGaps } from "../../js/clerk.js";

type DeskState = ReturnType<typeof emptyState>;

const INSTRUCTIONS = `You extract a food order for Saltanat Foods Limited. Return one JSON object and nothing else.
Keys: product, weight, buyer, name, phone, address, interest.
Use an empty string for anything not stated. Never invent a price, a city, or a missing fact.
product must be exactly one of: "Desi dry fruits gur", "Plain gur", "Shakkar", "A mix of the gur range", or "".
interest must be exactly one of: "Mustard oil", "Sesame oil", "Groundnut oil", "Desi ghee", "Honey", "Dates", or "".
buyer must be "home", "business", or "".
Map Urdu and Roman Urdu onto those names. خشک میوہ گڑ is Desi dry fruits gur. سادہ گڑ is Plain gur. شکر or shakkar is Shakkar. گھر is home. دکان is business.
Oils, ghee, honey, and dates are interest, not product.`;

export async function enrich(ai: Ai, model: string, state: DeskState, text: string): Promise<DeskState> {
  try {
    const result = await ai.run(model, {
      messages: [
        { role: "system", content: INSTRUCTIONS },
        { role: "user", content: JSON.stringify({ known: state, message: text }) }
      ],
      max_tokens: 280,
      temperature: 0.1
    });
    return fillGaps(state, parseExtraction(textOf(result)));
  } catch (error) {
    console.log(JSON.stringify({
      event: "ai_extract_failed",
      error: error instanceof Error ? error.name : "unknown"
    }));
    return state;
  }
}

function textOf(result: unknown): string {
  if (!result || typeof result !== "object") return "";
  const record = result as {
    response?: unknown;
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  if (typeof record.response === "string") return record.response;
  const content = record.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

function parseExtraction(raw: string): Record<string, string> {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return {};
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const key of ["product", "weight", "buyer", "name", "phone", "address", "interest"]) {
      const value = parsed[key];
      if (typeof value === "string") out[key] = value.trim();
    }
    return out;
  } catch {
    return {};
  }
}
