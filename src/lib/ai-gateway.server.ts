// Server-only Lovable AI Gateway REST helpers.
// Models: chat default google/gemini-3-flash-preview, embeddings openai/text-embedding-3-small (1536-dim, matches our vector column).

type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export async function aiChat(opts: {
  model?: string;
  system?: string;
  messages: ChatMessage[];
  response_format?: "text" | "json_object";
  temperature?: number;
}): Promise<string> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("LOVABLE_API_KEY missing");
  const body: Record<string, unknown> = {
    model: opts.model ?? "google/gemini-3-flash-preview",
    messages: [
      ...(opts.system ? [{ role: "system" as const, content: opts.system }] : []),
      ...opts.messages,
    ],
  };
  if (opts.temperature !== undefined) body.temperature = opts.temperature;
  if (opts.response_format === "json_object") body.response_format = { type: "json_object" };

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "rest",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`AI chat failed ${res.status}: ${txt.slice(0, 300)}`);
  }
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content ?? "";
}

export async function aiEmbed(
  input: string | string[],
  model: string = "openai/text-embedding-3-small",
): Promise<number[][]> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("LOVABLE_API_KEY missing");

  // text-embedding-3-small defaults to 1536 dims to match our vector(1536) column.
  const body: Record<string, unknown> = { model, input, dimensions: 1536 };

  const res = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "rest",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Embeddings failed ${res.status}: ${txt.slice(0, 300)}`);
  }
  const data = (await res.json()) as { data: Array<{ embedding: number[] }> };
  return data.data.map((d) => d.embedding);
}

// Utility: chunk plain text for embedding storage.
export function chunkText(text: string, maxChars = 1100, overlap = 150): string[] {
  const clean = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  if (clean.length <= maxChars) return clean ? [clean] : [];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + maxChars, clean.length);
    // try to break on paragraph/sentence
    if (end < clean.length) {
      const slice = clean.slice(start, end);
      const breakIdx = Math.max(slice.lastIndexOf("\n\n"), slice.lastIndexOf(". "));
      if (breakIdx > maxChars * 0.5) end = start + breakIdx + 1;
    }
    chunks.push(clean.slice(start, end).trim());
    start = end - overlap;
    if (start < 0) start = 0;
  }
  return chunks.filter(Boolean);
}
