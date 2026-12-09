import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { OrderSheetSchema } from "@/lib/schema";

export const maxDuration = 60;

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

const PROMPT = `당신은 포케코로 유니버스 AI 아이템 메이커의 주문서를 대신 써 주는 도우미입니다.
사용자가 마음에 들어 하는 아이템 이미지 1~3장을 올렸습니다.

1. 이미지들에서 사용자가 좋아할 만한 공통 요소(색, 소재감, 장식, 형태, 분위기)를 뽑습니다.
2. 그 요소들을 가장 잘 살리는 새 아이템의 주문서를 씁니다. 원본을 그대로 복제하지 않고, 같은 분위기의 새 아이템을 만든다고 생각합니다.
3. 스타일·소재·모티프 1·모티프 2는 반드시 주어진 선택지 중에서 고릅니다. 칸마다 근거 요소와 이유를 적습니다.
4. 선택지로 옮기지 못한 요소는 missing에 솔직하게 적습니다.
모든 설명은 한국어로 씁니다.`;

export async function POST(req: Request) {
  const body = (await req.json()) as { images?: { mediaType: string; data: string }[] };
  const images = (body.images ?? []).filter((i) =>
    MEDIA_TYPES.includes(i.mediaType as MediaType),
  );
  if (images.length < 1 || images.length > 3) {
    return Response.json({ error: "이미지를 1~3장 올려 주세요." }, { status: 400 });
  }

  const client = new Anthropic();
  try {
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      output_config: { effort: "medium", format: zodOutputFormat(OrderSheetSchema) },
      messages: [
        {
          role: "user",
          content: [
            ...images.map((img) => ({
              type: "image" as const,
              source: {
                type: "base64" as const,
                media_type: img.mediaType as MediaType,
                data: img.data,
              },
            })),
            { type: "text" as const, text: PROMPT },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return Response.json({ error: "AI가 이 이미지로는 주문서를 만들지 않았습니다." }, { status: 422 });
    }
    if (!response.parsed_output) {
      return Response.json({ error: "주문서를 읽지 못했습니다. 다시 시도해 주세요." }, { status: 502 });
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
