// 사용자가 고른 요소 이름이나 질문 답처럼 프롬프트에 들어가는 짧은 글. 길이와 개수를 제한합니다.
export const cleanNames = (list: unknown, maxLength = 30, maxCount = 20) =>
  (Array.isArray(list) ? list : [])
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, maxCount);
