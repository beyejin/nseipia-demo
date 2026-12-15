import { askClaude, validImages, type ImagePayload } from "@/lib/claude";
import { guard } from "@/lib/guard";
import { FeedbackSchema } from "@/lib/schema";

export const maxDuration = 60;

type Body = {
  image?: ImagePayload;
  elements?: string[];
  how?: string;
  order?: { itemType: string; color: string; style: string; material: string; motif1: string; motif2: string; keyword?: string };
};

export async function POST(req: Request) {
  const g = await guard<Body>(req);
  if ("error" in g) return g.error;
  const body = g.body;
  const images = validImages(body.image ? [body.image] : []);
  // 프롬프트에 들어가는 값은 문자열만 받고 길이와 개수를 제한합니다.
  const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const elements = (Array.isArray(body.elements) ? body.elements : []).map((x) => str(x, 30)).filter(Boolean).slice(0, 20);
  if (images.length !== 1 || !body.order || typeof body.order !== "object" || !elements.length) {
    return Response.json({ error: "결과 캡처 1장과 주문서가 필요합니다." }, { status: 400 });
  }
  const o = {
    itemType: str(body.order.itemType, 20),
    color: str(body.order.color, 30),
    style: str(body.order.style, 40),
    material: str(body.order.material, 40),
    motif1: str(body.order.motif1, 40),
    motif2: str(body.order.motif2, 40),
    keyword: str(body.order.keyword, 200),
  };
  const how = str(body.how, 800);
  const prompt = `포케코로 유니버스 AI 아이템 메이커로 주문해서 받은 결과 샘플 캡처입니다.

주문서: ${o.itemType} · ${o.color} · 스타일 ${o.style} · 소재 ${o.material} · 모티프 1 ${o.motif1} · 모티프 2 ${o.motif2}${o.keyword ? ` · 커스텀 키워드 "${o.keyword}"` : ""}
사용자가 살리고 싶었던 요소: ${elements.join(", ")}

1. 살리고 싶었던 요소 하나하나가 결과에 보이는지 판단해 seen / notSeen으로 나눕니다. 근거를 note에 짧게 적고, 안 보인 요소는 cause에 이유를 추정해 적습니다.${how ? `\n   칸별로 요소를 옮긴 방식: ${how}` : ""}
2. 결과가 의도와 얼마나 맞는지 summary에 솔직하게 씁니다.
3. 다음 주문에서 안 보인 요소를 살리려면 4칸과 커스텀 키워드 중 무엇을 바꿔야 할지 정합니다. 주문 결과가 나오기까지 하루가 걸리므로, 무엇이 효과였는지 알 수 있게 **4칸과 키워드를 통틀어 최대 1곳만** change=true로 둡니다. 나머지는 change=false, to는 지금 값 그대로 둡니다.
   키워드에 넣은 요소가 안 보이면 키워드를 고치는 것도 후보입니다. 키워드를 바꿀 때는 to에 바꾼 키워드 전체를 영어로만, 공백 포함 200자 이내로 씁니다. 안 보인 요소를 앞쪽으로 옮기고, 두 번째 색은 붙는 부위와 함께 씁니다(예: small navy lettering on chest only).${o.keyword ? "" : "\n   지금 커스텀 키워드가 비어 있습니다. 이용자의 키워드 칸이 잠겨 있을 수 있으므로 keyword는 change=false, to는 빈 문자열로 둡니다."}
모든 설명은 한국어로 쓰고, 중간점(·)은 쓰지 않습니다.`;
  return askClaude(images, prompt, FeedbackSchema);
}
