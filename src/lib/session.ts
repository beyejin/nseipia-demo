// 주문서와 대화를 이 브라우저(localStorage)에 저장합니다. 게임 결과를 몇 시간 뒤에 받아도
// 새로고침이나 탭 닫기 뒤에 같은 주문서로 결과를 비교할 수 있게 하기 위해서입니다.
const KEY = "nseipia.session.v1";

export function loadSession<T>(): T | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as T;
  } catch {}
  return null;
}

// 저장 공간이 차면 false를 돌려줍니다.
export function saveSession(data: unknown) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
