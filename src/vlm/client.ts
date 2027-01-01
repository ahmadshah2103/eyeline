export interface VlmClient {
  complete(input: { prompt: string; imagePng: Buffer }): Promise<string>;
}

export function resolveVlmClient(): VlmClient | null {
  const provider = (process.env.EYELINE_VLM_PROVIDER ?? process.env.UX_CRITIC_VLM_PROVIDER ?? "").toLowerCase();
  if (provider === "gemini" || (!provider && process.env.GEMINI_API_KEY)) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return null;
    return geminiClient(key, process.env.EYELINE_VLM_MODEL ?? process.env.UX_CRITIC_VLM_MODEL ?? process.env.GEMINI_MODEL ?? "gemini-2.0-flash");
  }
  const openaiKey = process.env.OPENAI_API_KEY ?? process.env.EYELINE_VLM_API_KEY ?? process.env.UX_CRITIC_VLM_API_KEY;
  if (provider === "openai" || openaiKey) {
    if (!openaiKey) return null;
    return openaiClient({
      apiKey: openaiKey,
      baseUrl: process.env.EYELINE_VLM_BASE_URL ?? process.env.UX_CRITIC_VLM_BASE_URL ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
      model: process.env.EYELINE_VLM_MODEL ?? process.env.UX_CRITIC_VLM_MODEL ?? process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
    });
  }
  return null;
}

function openaiClient(opts: { apiKey: string; baseUrl: string; model: string }): VlmClient {
  return {
    async complete({ prompt, imagePng }) {
      const response = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: opts.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: `data:image/png;base64,${imagePng.toString("base64")}` } },
              ],
            },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(`OpenAI-compatible VLM error ${response.status}: ${await response.text()}`);
      }
      const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      return json.choices?.[0]?.message?.content ?? "";
    },
  };
}

function geminiClient(apiKey: string, model: string): VlmClient {
  return {
    async complete({ prompt, imagePng }) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                { inlineData: { mimeType: "image/png", data: imagePng.toString("base64") } },
              ],
            },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(`Gemini VLM error ${response.status}: ${await response.text()}`);
      }
      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    },
  };
}
