import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
export type ImagePayload = { mediaType: string; data: string };

export function validImages(images: unknown) {
  return (Array.isArray(images) ? images : []).filter(
    (i): i is ImagePayload => typeof i?.data === "string" && MEDIA_TYPES.includes(i.mediaType as MediaType),
  );
}

// 이미지 + 지시문을 보내고, 스키마에 맞는 JSON을 받아 Response로 돌려줍니다.
export async function askClaude<T extends z.ZodType>(images: ImagePayload[], prompt: string, schema: T) {
  const client = new Anthropic();
  try {
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      output_config: { effort: "medium", format: zodOutputFormat(schema) },
      messages: [
        {
          role: "user",
          content: [
            ...images.map((img) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: img.mediaType as MediaType, data: img.data },
            })),
            { type: "text" as const, text: prompt },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal") {
      return Response.json({ error: "AI가 이 이미지로는 답하지 않았습니다." }, { status: 422 });
    }
    if (!response.parsed_output) {
      return Response.json({ error: "AI 답을 읽지 못했습니다. 다시 시도해 주세요." }, { status: 502 });
    }
    return Response.json(response.parsed_output);
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.error("Claude API error", error.status, error.message);
      return Response.json({ error: `AI 호출 실패 (${error.status ?? "연결"})` }, { status: 502 });
    }
    throw error;
  }
}
