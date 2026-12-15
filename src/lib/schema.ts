import { z } from "zod";
import { MATERIALS, MOTIFS_1, MOTIFS_2, STYLES } from "./options";

// 요소를 칸으로 옮긴 방식. 못 옮긴 요소는 missing에 따로 둡니다.
export const HOW = ["직접", "가까운 선택지", "분위기로 흡수"] as const;
export type How = (typeof HOW)[number];

const slot = <T extends readonly [string, ...string[]]>(options: T) =>
  z.object({
    value: z.enum(options),
    sources: z.array(z.string()).describe("이 칸의 근거가 된 요소 이름 (elements의 name 그대로)"),
    reason: z.string().describe("이 값을 고른 이유, 한국어 한 문장"),
    how: z
      .enum(HOW)
      .describe(
        "근거 요소를 이 칸으로 옮긴 방식. 직접: 같은 뜻의 선택지가 있음(리본 → Ribbon). 가까운 선택지: 같은 것이 없어 가장 가까운 것으로 바꿈(날개 → Angel). 분위기로 흡수: 특정 사물이 아니라 전체 분위기로 녹임(금색 장식 → Fantasy)",
      ),
  });

export const OrderSheetSchema = z.object({
  elements: z
    .array(
      z.object({
        name: z.string().describe("요소 이름, 한국어 짧게 (예: 흰색, 금색 장식, 리본)"),
        kind: z.enum(["색", "소재감", "장식", "형태", "분위기"]),
      }),
    )
    .describe("이미지·그림·말에서 뽑은, 사용자가 원하는 옷의 요소"),
  itemType: z.string().describe("만들 아이템 종류 추천, 한국어 (예: 드레스)"),
  color: z.string().describe("주문 화면에서 고를 대표 색, 한국어 (예: 흰색)"),
  slots: z.object({
    style: slot(STYLES),
    material: slot(MATERIALS),
    motif1: slot(MOTIFS_1),
    motif2: slot(MOTIFS_2),
  }),
  keyword: z
    .object({
      text: z.string().describe("게임 Custom Keywords 칸에 그대로 넣을 영어 키워드. 쉼표로 구분, 공백 포함 200자 이내"),
      sources: z.array(z.string()).describe("키워드로 넣은 요소 이름 (elements의 name 그대로)"),
      ko: z.string().describe("키워드 뜻을 한국어로 짧게"),
    })
    .nullable()
    .describe("4칸으로 못 옮긴 요소를 담는 커스텀 키워드. 키워드 기능 추가 전에 저장한 예시만 null"),
  missing: z
    .array(z.object({ element: z.string(), why: z.string() }))
    .describe("4칸과 커스텀 키워드 어디에도 못 넣은 요소와 이유. 고른 부위 한 개에 들어갈 수 없어 뺀 요소도 여기에 둡니다"),
});

export type OrderSheet = z.infer<typeof OrderSheetSchema>;

// 주문서 전에 고를 요소 목록
export const ElementsSchema = z.object({
  elements: z
    .array(
      z.object({
        name: z.string().describe("요소 이름, 한국어 짧게 (예: 회색, 리본, 줄무늬)"),
        kind: z.enum(["색", "소재감", "장식", "형태", "분위기"]),
      }),
    )
    .describe("이미지와 말에서 뽑은, 고른 부위에 들어갈 수 있는 요소. 많아야 12개"),
});

export type Elements = z.infer<typeof ElementsSchema>;

const keepOrChange = <T extends readonly [string, ...string[]]>(options: T) =>
  z.object({
    change: z.boolean().describe("다음 주문에서 이 칸을 바꿀지"),
    to: z.enum(options).describe("바꿀 값. 바꾸지 않으면 지금 값 그대로"),
    why: z.string().describe("이유, 한국어 한 문장"),
  });

export const CAUSES = [
  "칸 경쟁에서 밀림",
  "가까운 선택지라 약함",
  "실루엣이 덮어씀",
  "직접 넣었는데 안 나옴",
  "키워드에 넣었는데 안 나옴",
] as const;

export const FeedbackSchema = z.object({
  seen: z
    .array(z.object({ element: z.string(), note: z.string() }))
    .describe("의도 요소 중 결과 샘플에 보이는 것"),
  notSeen: z
    .array(
      z.object({
        element: z.string(),
        note: z.string(),
        cause: z
          .enum(CAUSES)
          .describe(
            "안 보인 이유 추정. 칸 경쟁에서 밀림: 넣을 칸이 없어 주문서에 못 들어감. 가까운 선택지라 약함: 가까운 선택지·분위기로 옮겨 결과에 약하게 나옴. 실루엣이 덮어씀: 종류·실루엣 모양이 결과를 좌우함. 직접 넣었는데 안 나옴: 같은 뜻의 선택지를 넣었는데도 안 보임. 키워드에 넣었는데 안 나옴: 커스텀 키워드에 적었는데도 안 보임",
          ),
      }),
    )
    .describe("의도 요소 중 결과 샘플에 안 보이는 것"),
  summary: z.string().describe("결과가 의도와 얼마나 맞는지 한국어 한두 문장"),
  next: z.object({
    style: keepOrChange(STYLES),
    material: keepOrChange(MATERIALS),
    motif1: keepOrChange(MOTIFS_1),
    motif2: keepOrChange(MOTIFS_2),
    keyword: z.object({
      change: z.boolean().describe("다음 주문에서 커스텀 키워드를 바꿀지"),
      to: z
        .string()
        .describe("바꾼 커스텀 키워드 전체. 영어만, 공백 포함 200자 이내. 바꾸지 않으면 지금 키워드 그대로(없으면 빈 문자열)"),
      why: z.string().describe("이유, 한국어 한 문장"),
    }),
  }),
});

export type Feedback = z.infer<typeof FeedbackSchema>;

// 주문서 전에 묻는 질문. 두 선택지 사이에서 갈리는 칸만, 많아야 3개입니다.
export const QuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        slot: z.enum(["style", "material", "motif1", "motif2"]).describe("이 질문으로 정할 칸"),
        ask: z.string().describe("칸 이름이나 영어 선택지 이름 없이 일상 말로 쓴 짧은 질문, 한국어 (예: 비치는 천도 괜찮아요?)"),
        options: z
          .array(
            z.object({
              label: z.string().describe("탭할 답, 한국어로 짧게 (예: 비쳐도 좋아요)"),
              means: z.string().describe("이 답을 고르면 기울 선택지 값 (영어 선택지 이름 그대로)"),
            }),
          )
          .describe("답 2~4개"),
      }),
    )
    .describe("갈리는 칸에 대한 질문 0~3개. 입력만으로 칸이 분명하면 빈 배열"),
});

export type Questions = z.infer<typeof QuestionsSchema>;
