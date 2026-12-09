import { z } from "zod";
import { MATERIALS, MOTIFS_1, MOTIFS_2, STYLES } from "./options";

const slot = <T extends readonly [string, ...string[]]>(options: T) =>
  z.object({
    value: z.enum(options),
    sources: z.array(z.string()).describe("이 칸의 근거가 된 요소 이름 (elements의 name 그대로)"),
    reason: z.string().describe("이 값을 고른 이유, 한국어 한 문장"),
  });

export const OrderSheetSchema = z.object({
  elements: z
    .array(
      z.object({
        name: z.string().describe("요소 이름, 한국어 짧게 (예: 흰색, 금색 장식, 리본)"),
        kind: z.enum(["색", "소재감", "장식", "형태", "분위기"]),
      }),
    )
    .describe("올린 이미지들에서 사용자가 좋아할 만한 공통 요소"),
  itemType: z.string().describe("만들 아이템 종류 추천, 한국어 (예: 드레스)"),
  color: z.string().describe("주문 화면에서 고를 대표 색, 한국어 (예: 흰색)"),
  slots: z.object({
    style: slot(STYLES),
    material: slot(MATERIALS),
    motif1: slot(MOTIFS_1),
    motif2: slot(MOTIFS_2),
  }),
  missing: z
    .array(z.object({ element: z.string(), why: z.string() }))
    .describe("4칸 선택지로 옮기지 못한 요소와 이유"),
});

export type OrderSheet = z.infer<typeof OrderSheetSchema>;
