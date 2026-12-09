import type { OrderSheet } from "./schema";

// 2026-12-10 배포 사이트에 실제 캡처 1장을 넣어 받은 AI 결과를 그대로 저장했습니다.
// 입력: 민트 조끼(금색 날개 장식), 흰 퍼프소매 블라우스, 리본 부츠를 표시한 캡처
export const EXAMPLE_INPUT = ["민트 조끼 (금색 날개 장식)", "흰 퍼프소매 블라우스", "리본 레이스업 부츠"];

export const EXAMPLE_SHEET: OrderSheet = {
  elements: [
    { name: "흰색", kind: "색" },
    { name: "민트 그린", kind: "색" },
    { name: "금색 장식 테두리", kind: "장식" },
    { name: "날개 문양", kind: "장식" },
    { name: "리본 레이스업", kind: "장식" },
    { name: "풍성한 퍼프 소매", kind: "형태" },
    { name: "은은한 광택감", kind: "소재감" },
    { name: "천사 같은 우아함", kind: "분위기" },
  ],
  itemType: "원피스·드레스",
  color: "흰색",
  slots: {
    style: {
      value: "Fantasy",
      sources: ["날개 문양", "천사 같은 우아함", "금색 장식 테두리"],
      reason: "금빛 날개 장식과 하얀 퍼프 소매가 어우러진 천상의 분위기가 판타지 스타일과 가장 잘 맞습니다.",
    },
    material: {
      value: "Satin",
      sources: ["은은한 광택감", "풍성한 퍼프 소매"],
      reason: "하얀 소매와 조끼에 보이는 매끈하고 은은한 광택을 새틴으로 살릴 수 있습니다.",
    },
    motif1: {
      value: "Ribbon",
      sources: ["리본 레이스업"],
      reason: "체크한 부츠의 리본 레이스업 디테일을 드레스에도 이어 주기 위해 리본을 골랐습니다.",
    },
    motif2: {
      value: "Angel",
      sources: ["날개 문양", "천사 같은 우아함"],
      reason: "조끼의 금색 날개 장식이 주는 천사 이미지를 그대로 담을 수 있는 모티프입니다.",
    },
  },
  missing: [
    { element: "민트 그린", why: "대표 색은 하나만 고를 수 있어 흰색을 택했고, 민트 포인트 색은 넣을 칸이 없습니다." },
    { element: "금색 장식 테두리", why: "금색 트림이나 필리그리 같은 금속 장식을 지정할 선택지가 없습니다." },
    { element: "풍성한 퍼프 소매", why: "소매 모양 같은 실루엣을 지정하는 칸이 없습니다." },
  ],
};
