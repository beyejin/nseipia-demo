import { askClaude, validImages, type ImagePayload } from "@/lib/claude";
import { FeedbackSchema } from "@/lib/schema";

export const maxDuration = 60;

type Body = {
  image?: ImagePayload;
  elements?: string[];
  how?: string;
  order?: { itemType: string; color: string; style: string; material: string; motif1: string; motif2: string; keyword?: string };
};

export async function POST(req: Request) {
  const body = (await req.json()) as Body;
  const images = validImages(body.image ? [body.image] : []);
  if (images.length !== 1 || !body.order || !body.elements?.length) {
    return Response.json({ error: "결과 캡처 1장과 주문서가 필요합니다." }, { status: 400 });
  }
  const o = body.order;
  const prompt = `포케코로 유니버스 AI 아이템 메이커로 주문해서 받은 결과 샘플 캡처입니다.

주문서: ${o.itemType} · ${o.color} · 스타일 ${o.style} · 소재 ${o.material} · 모티프 1 ${o.motif1} · 모티프 2 ${o.motif2}${o.keyword ? ` · 커스텀 키워드 "${o.keyword.slice(0, 200)}"` : ""}
사용자가 살리고 싶었던 요소: ${body.elements.join(", ")}

1. 살리고 싶었던 요소 하나하나가 결과에 보이는지 판단해 seen / notSeen으로 나눕니다. 근거를 note에 짧게 적고, 안 보인 요소는 cause에 이유를 추정해 적습니다.${body.how ? `\n   칸별로 요소를 옮긴 방식: ${body.how.slice(0, 500)}` : ""}
2. 결과가 의도와 얼마나 맞는지 summary에 솔직하게 씁니다.
3. 다음 주문에서 안 보인 요소를 살리려면 4칸 중 무엇을 바꿔야 할지 정합니다. 주문 결과가 나오기까지 하루가 걸리므로, 무엇이 효과였는지 알 수 있게 **최대 1칸만** change=true로 둡니다. 나머지 칸은 change=false, to는 지금 값 그대로 둡니다.
모든 설명은 한국어로 쓰고, 중간점(·)은 쓰지 않습니다.`;
  return askClaude(images, prompt, FeedbackSchema);
}
