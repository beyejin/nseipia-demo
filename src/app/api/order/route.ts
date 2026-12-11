import { askClaude, validImages, type ImagePayload } from "@/lib/claude";
import { PARTS } from "@/lib/options";
import { OrderSheetSchema } from "@/lib/schema";

export const maxDuration = 60;

const prompt = (part: string) => `당신은 포케코로 유니버스 AI 아이템 메이커의 주문서를 대신 써 주는 도우미입니다.
사용자는 원하는 "${part}" 한 개를 AI 아이템 메이커로 뽑고 싶어 합니다. 그 모습을 보여 주려고 캡처 1~3장을 올렸습니다. 원하는 ${part}에 가까운 아이템 사진이거나, 마음에 들어 모아 둔 아이템들입니다. 표시한 아이템이 있으면 그것만 보고, 배경과 소품은 무시합니다.

1. 원하는 모습의 요소(색, 소재감, 장식, 형태, 분위기)를 뽑습니다. 사진이 1장이면 그 아이템에서, 여러 장이면 아이템들에 공통으로 반복되는 요소를 우선 뽑습니다.
1-1. AI 아이템 메이커는 고른 종류의 아이템 한 개(${part})만 만듭니다. 사진 속 다른 부위(예: ${part}가 아닌 신발, 하의, 날개 장식)에만 붙어 있어 ${part}에 들어갈 수 없는 요소는 칸의 근거로 쓰지 않고, missing에 "${part} 한 개에 들어갈 수 없음"이라는 이유로 적습니다. 색, 소재감, 프릴, 소매 모양처럼 ${part}에 들어갈 수 있는 요소만 칸에 남깁니다.
2. 남긴 요소가 최대한 살아나는 ${part}의 주문서를 씁니다. 원본을 그대로 복제하려 하지 말고, 원하는 모습의 요소를 선택지로 옮깁니다.
3. 스타일·소재·모티프 1·모티프 2는 반드시 주어진 선택지 중에서 고릅니다. 칸마다 근거 요소(elements의 name 그대로)와 이유를 적고, how에 요소를 옮긴 방식(직접 · 가까운 선택지 · 분위기로 흡수)을 정직하게 적습니다. 같은 뜻의 선택지가 없으면 "직접"이라고 하지 않습니다.
4. color는 주문 화면에서 고를 대표 색 하나만 짧게 씁니다 (예: 흰색).
5. 선택지로 옮기지 못한 요소는 missing에 솔직하게 적습니다. 장식의 위치(가슴, 소매, 밑단 등)와 두 번째 색은 넣을 칸이 없으므로, 중요한 것이면 missing에 넣습니다.
모든 설명은 한국어로 씁니다.`;

export async function POST(req: Request) {
  const body = (await req.json()) as { images?: ImagePayload[]; part?: string };
  const images = validImages(body.images);
  if (images.length < 1 || images.length > 3) {
    return Response.json({ error: "이미지를 1~3장 올려 주세요." }, { status: 400 });
  }
  const part = PARTS.includes(body.part as (typeof PARTS)[number]) ? body.part! : "상의";
  const res = await askClaude(images, prompt(part), OrderSheetSchema);
  if (!res.ok) return res;
  return Response.json({ ...(await res.json()), itemType: part });
}
