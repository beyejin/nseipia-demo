// API 남용을 줄이는 최소 방어: IP별 호출 제한 + 안전한 JSON 읽기.
// 메모리에만 세므로 Vercel 인스턴스가 여러 개 뜨면 인스턴스마다 따로 셉니다(완전한 차단은 아님).

const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 20; // 한 IP가 10분에 부를 수 있는 AI 호출 수 (네 API 합산)
const hits = new Map<string, number[]>();

function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

// 막아야 하면 429 Response, 아니면 요청 본문(JSON)을 돌려줍니다.
export async function guard<T>(req: Request): Promise<{ body: T } | { error: Response }> {
  const now = Date.now();
  const ip = clientIp(req);
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(ip, recent);
    return { error: Response.json({ error: "요청이 너무 많습니다. 10분 뒤에 다시 시도해 주세요." }, { status: 429 }) };
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] >= WINDOW_MS) hits.delete(k);

  try {
    return { body: (await req.json()) as T };
  } catch {
    return { error: Response.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 }) };
  }
}
