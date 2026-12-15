"use client";

import { useEffect, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import {
  ChatComposer,
  ChatComposerDrawer,
  ChatLayout,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
} from "@astryxdesign/core/Chat";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { VStack } from "@astryxdesign/core/VStack";
import { EXAMPLE_INPUT, EXAMPLE_SHEET } from "@/lib/example";
import { KEYWORD_MAX, MAX_IMAGES, PARTS, SLOTS, type SlotKey } from "@/lib/options";
import type { Elements, Feedback, How, OrderSheet, Questions } from "@/lib/schema";
import { loadSession, saveSession } from "@/lib/session";
import { Bookmarks } from "./Bookmarks";
import { DrawPad } from "./DrawPad";

type Input = { src: string; label: string };
type Choice = Record<SlotKey, string> & { color: string; itemType: string; keyword: string };
type Line = [string, string];
type Pick = "must" | "avoid";
type Request = { images: { mediaType: string; data: string }[]; text: string; part: string };
type Question = Questions["questions"][number];

// 질문에서 따로 붙이는 답. 고르면 그 칸은 AI가 입력만 보고 정합니다.
const NOT_SURE = "잘 모르겠어요";

// 요소 고르기 단계: 꼭 넣을 것 → 뺄 것 → 주문서
const PICK_STEP: Record<Pick, { no: string; title: string; hint: string; next: string }> = {
  must: {
    no: "1/2",
    title: "꼭 넣을 것을 골라 주세요",
    hint: "사진과 말에서 찾은 요소예요. 결과에 꼭 나와야 하는 것만 눌러 주세요. 없으면 바로 다음으로 가도 돼요.",
    next: "다음: 뺄 것 고르기",
  },
  avoid: {
    no: "2/2",
    title: "뺄 것을 골라 주세요",
    hint: "사진에 보여도 원하지 않는 것을 눌러 주세요. 빼면 비슷한 모티프도 고르지 않아요.",
    next: "다음",
  },
};

// 대화에 쌓이는 말풍선. 버튼이 있는 말풍선은 맨 마지막일 때만 버튼을 보여 줍니다.
type NewMsg =
  | { from: "user"; inputs: Input[]; text: string; part?: string }
  | { from: "ai"; kind: "intro" }
  | { from: "ai"; kind: "loading"; text: string }
  | { from: "ai"; kind: "error"; text: string }
  | { from: "ai"; kind: "pick"; step: Pick; elements: string[] }
  | { from: "ai"; kind: "ask"; question: Question; no: string }
  | { from: "ai"; kind: "sheet"; sheet: OrderSheet; example: boolean }
  | { from: "ai"; kind: "edit" }
  | { from: "ai"; kind: "order"; lines: Line[]; edited: number }
  | { from: "ai"; kind: "feedback"; feedback: Feedback; choice: Choice };
type Msg = NewMsg & { id: number };
type AiMsg = Extract<Msg, { from: "ai" }>;
type Saved = {
  messages: Msg[];
  sheet: OrderSheet | null;
  choice: Choice | null;
  part: string;
  lastRequest: Request | null;
  picks: Record<string, Pick>;
  questions: Question[];
  answers: string[];
};

const CHOICE_KEYS: (keyof Choice)[] = ["itemType", "color", "style", "material", "motif1", "motif2", "keyword"];

// 게임 Custom Keywords 칸에 못 들어가는 글: 200자 초과, 한국어. (영어나 일본어만 받습니다.)
function keywordProblem(text: string) {
  if (text.length > KEYWORD_MAX) return `${KEYWORD_MAX}자를 넘었어요 (${text.length}자). 줄여야 게임에 들어가요.`;
  if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(text)) return "한국어는 게임 키워드 칸에 안 들어가요. 영어나 일본어로 써 주세요.";
  return null;
}

// 옮긴 방식을 칸 오른쪽에 짧게 표시합니다.
const HOW_TAG: Record<How, [string, string]> = {
  직접: ["그대로", "g-how-direct"],
  "가까운 선택지": ["비슷", "g-how-near"],
  "분위기로 흡수": ["분위기", "g-how-mood"],
};

// 게임 New Order 화면에 쓰인 칸 이름
const GAME_LABEL: Record<SlotKey, string> = { style: "Style", material: "Fabric", motif1: "Motif 1", motif2: "Motif 2" };

// 큰 캡처를 JPEG로 줄여 요청 크기를 Vercel 한도(4.5MB) 안에 둡니다.
async function toDataUrl(file: File, max = 960) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

const fromDataUrl = (src: string) => ({ mediaType: src.slice(5, src.indexOf(";")), data: src.split(",")[1] });

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "알 수 없는 오류");
  return data as T;
}

function initialChoice(sheet: OrderSheet): Choice {
  return {
    itemType: sheet.itemType,
    color: sheet.color,
    style: sheet.slots.style.value,
    material: sheet.slots.material.value,
    motif1: sheet.slots.motif1.value,
    motif2: sheet.slots.motif2.value,
    keyword: sheet.keyword?.text ?? "",
  };
}

function Bot({ size = 32 }: { size?: number }) {
  return (
    <span className="g-bot" style={{ width: size, height: size }}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 26 26" aria-hidden="true">
        <rect x="4" y="7" width="18" height="14" rx="4" fill="var(--game-ink)" />
        <rect x="8" y="11.5" width="3" height="4" rx="1" fill="var(--game-mint)" />
        <rect x="15" y="11.5" width="3" height="4" rx="1" fill="var(--game-mint)" />
      </svg>
    </span>
  );
}

// 주문서 카드: 남색 머리띠(도트 라벨 + 제목) 아래 흰 몸통 한 겹
function GameCard({ label, title, no, children }: { label: string; title: string; no?: string; children: React.ReactNode }) {
  return (
    <VStack className="g-sheet" width="100%">
      <HStack className="g-sheet-head" hAlign="between" vAlign="center">
        <VStack gap={0.5}>
          <span className="g-pixel">{label}</span>
          <span className="g-sheet-title">{title}</span>
        </VStack>
        {no && (
          <span className="g-pixel" style={{ fontSize: 15 }}>
            {no}
          </span>
        )}
      </HStack>
      <VStack gap={2} padding={3}>
        {children}
      </VStack>
    </VStack>
  );
}

function Section({ children, end }: { children: React.ReactNode; end?: React.ReactNode }) {
  return (
    <HStack gap={1.5} vAlign="center">
      <span className="g-section" aria-hidden="true">
        ✦
      </span>
      <span className="g-section" style={{ flex: 1 }}>
        {children}
      </span>
      {end}
    </HStack>
  );
}

const Dots = () => <hr className="g-dots" style={{ margin: 0, border: 0, borderTop: "2px dotted var(--game-line)" }} />;

function ItemCards({ inputs }: { inputs: Input[] }) {
  return (
    <HStack gap={1.5} hAlign="end">
      {inputs.map((input, i) => (
        <VStack key={input.src} className="g-item">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={input.src} alt={input.label} />
          <span className="g-pixel">#{String(i + 1).padStart(2, "0")}</span>
        </VStack>
      ))}
    </HStack>
  );
}

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([{ id: 0, from: "ai", kind: "intro" }]);
  const [inputs, setInputs] = useState<Input[]>([]);
  const [text, setText] = useState("");
  const [part, setPart] = useState<string>("상의");
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [sheetOpen, setSheetOpen] = useState<"draw" | "bookmark" | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [whyOpen, setWhyOpen] = useState<number | null>(null);
  // 마지막으로 보낸 재료와 요소 칩 선택. 다시 만들 때 같은 재료에 선택만 더해 보냅니다.
  const [lastRequest, setLastRequest] = useState<Request | null>(null);
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  // 갈리는 칸 질문과 지금까지 고른 답. 답을 다 고르면 주문서를 만듭니다.
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const nextId = useRef(1);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLInputElement>(null);
  // 저장한 대화를 불러온 뒤에만 저장합니다. 불러오기 전 첫 화면으로 덮어쓰지 않기 위해서입니다.
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const saved = loadSession<Saved>();
    if (saved?.messages?.length) {
      setMessages(saved.messages);
      setSheet(saved.sheet);
      setChoice(saved.choice);
      setPart(saved.part);
      setLastRequest(saved.lastRequest);
      setPicks(saved.picks);
      setQuestions(saved.questions ?? []);
      setAnswers(saved.answers ?? []);
      nextId.current = Math.max(...saved.messages.map((m) => m.id)) + 1;
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    // 이미지는 저장하지 않습니다. 북마크와 같은 저장 공간(보통 5MB)을 나눠 쓰기 때문입니다.
    // 진행 중 말풍선도 빼서, 다시 열었을 때 멈춘 로딩이 남지 않게 합니다.
    const kept = messages
      .filter((m) => !(m.from === "ai" && m.kind === "loading"))
      .map((m) =>
        m.from === "user" && m.inputs.length > 0
          ? { ...m, inputs: [], text: [`이미지 ${m.inputs.length}장`, m.text].filter(Boolean).join(", ") }
          : m,
      );
    const last = kept[kept.length - 1];
    const saved: Saved = {
      messages: kept,
      sheet,
      choice,
      part,
      // 요소 고르기와 질문 중일 때만 주문서를 만들 재료가 필요합니다. 이때는 이미지도 함께 둡니다.
      lastRequest: last.from === "ai" && (last.kind === "pick" || last.kind === "ask") ? lastRequest : null,
      picks,
      questions,
      answers,
    };
    // 공간이 모자라면 재료 이미지를 빼고 주문서만이라도 남깁니다.
    if (!saveSession(saved)) saveSession({ ...saved, lastRequest: null });
  }, [restored, messages, sheet, choice, part, lastRequest, picks, questions, answers]);

  const make =(m: NewMsg): Msg => ({ ...m, id: nextId.current++ });
  const push = (...ms: NewMsg[]) => setMessages((prev) => [...prev, ...ms.map(make)]);
  // "loading" 말풍선을 결과 말풍선으로 바꿉니다.
  const replaceLoading = (m: NewMsg) =>
    setMessages((prev) => [...prev.filter((x) => !(x.from === "ai" && x.kind === "loading")), make(m)]);

  function addInputs(next: Input[]) {
    setInputs((prev) => {
      const known = new Set(prev.map((i) => i.src));
      return [...prev, ...next.filter((i) => !known.has(i.src))].slice(0, MAX_IMAGES);
    });
  }

  async function addFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, MAX_IMAGES);
    addInputs(await Promise.all(files.map(async (f) => ({ src: await toDataUrl(f), label: f.name }))));
  }

  function openSheet(next: OrderSheet, example: boolean) {
    setSheet(next);
    setChoice(initialChoice(next));
    replaceLoading({ from: "ai", kind: "sheet", sheet: next, example });
  }

  async function send(value: string) {
    const said = value.trim();
    if (busy || (inputs.length === 0 && !said)) return;
    const sent = inputs;
    push({ from: "user", inputs: sent, text: said, part }, { from: "ai", kind: "loading", text: "원하는 요소를 찾고 있어요…" });
    setInputs([]);
    setText("");
    setBusy(true);
    try {
      const request = { images: sent.map((i) => fromDataUrl(i.src)), text: said, part };
      setLastRequest(request);
      setPicks({});
      const found = await post<Elements>("/api/elements", request);
      replaceLoading({ from: "ai", kind: "pick", step: "must", elements: found.elements.map((e) => e.name) });
    } catch (e) {
      replaceLoading({ from: "ai", kind: "error", text: e instanceof Error ? e.message : "요소를 찾지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  const picked = (p: Pick) => Object.keys(picks).filter((k) => picks[k] === p);

  async function makeOrder(answered: string[]) {
    if (!lastRequest) return;
    setBusy(true);
    try {
      openSheet(
        await post<OrderSheet>("/api/order", { ...lastRequest, must: picked("must"), avoid: picked("avoid"), answers: answered }),
        false,
      );
    } catch (e) {
      replaceLoading({ from: "ai", kind: "error", text: e instanceof Error ? e.message : "주문서를 만들지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  const askMsg = (list: Question[], i: number): NewMsg => ({
    from: "ai",
    kind: "ask",
    question: list[i],
    no: `${i + 1}/${list.length}`,
  });

  // 질문 하나에 답합니다. 남은 질문이 있으면 다음 질문을, 없으면 주문서를 만듭니다.
  function answer(q: Question, label: string) {
    if (busy) return;
    const option = q.options.find((o) => o.label === label);
    const next = option ? [...answers, `${q.ask} → ${option.label} (${option.means})`] : answers;
    setAnswers(next);
    const i = questions.indexOf(q) + 1;
    if (i < questions.length) {
      push({ from: "user", inputs: [], text: label }, askMsg(questions, i));
      return;
    }
    push({ from: "user", inputs: [], text: label }, { from: "ai", kind: "loading", text: "답한 대로 주문서를 쓰고 있어요…" });
    makeOrder(next);
  }

  // 한 단계를 마칩니다. 꼭 넣을 것 다음에는 뺄 것을, 뺄 것 다음에는 갈리는 칸 질문을 받아 옵니다.
  async function finishStep(step: Pick, elements: string[]) {
    if (busy || !lastRequest) return;
    const chosen = picked(step);
    const said = `${step === "must" ? "꼭 넣을 것" : "뺄 것"}: ${chosen.length ? chosen.join(", ") : "없음"}`;
    if (step === "must") {
      push({ from: "user", inputs: [], text: said }, { from: "ai", kind: "pick", step: "avoid", elements });
      return;
    }
    push({ from: "user", inputs: [], text: said }, { from: "ai", kind: "loading", text: "더 물어볼 게 있는지 보고 있어요…" });
    setAnswers([]);
    setBusy(true);
    let found: Question[] = [];
    try {
      found = (await post<Questions>("/api/questions", { ...lastRequest, must: picked("must"), avoid: chosen })).questions;
    } catch {
      // 질문을 못 받아도 주문서는 만들 수 있으므로 바로 넘어갑니다.
    }
    setQuestions(found);
    setBusy(false);
    if (found.length === 0) {
      replaceLoading({ from: "ai", kind: "loading", text: "고른 대로 주문서를 쓰고 있어요…" });
      await makeOrder([]);
      return;
    }
    replaceLoading(askMsg(found, 0));
  }

  function tryExample() {
    push({ from: "user", inputs: [], text: `예시로 해 볼게요: ${EXAMPLE_INPUT.join(", ")}` });
    openSheet(EXAMPLE_SHEET, true);
  }

  function confirm(current: Choice, said: string) {
    const original = sheet ? initialChoice(sheet) : current;
    const edited = CHOICE_KEYS.filter((k) => current[k].trim() !== original[k]).length;
    const lines: Line[] = [
      ["종류", current.itemType],
      ["색", current.color],
      ...SLOTS.map((s): Line => [s.label, current[s.key]]),
      ...(current.keyword.trim() ? [["키워드", current.keyword.trim()] as Line] : []),
    ];
    push({ from: "user", inputs: [], text: said }, { from: "ai", kind: "order", lines, edited });
  }

  async function compare(file: File | undefined) {
    if (!file || !sheet || !choice) return;
    const src = await toDataUrl(file, 1280);
    push(
      { from: "user", inputs: [{ src, label: "결과 샘플" }], text: "샘플이 나왔어요" },
      { from: "ai", kind: "loading", text: "샘플을 원했던 요소와 비교하고 있어요…" },
    );
    setBusy(true);
    try {
      const how = SLOTS.map((s) => {
        const slot = sheet.slots[s.key];
        return choice[s.key] === slot.value
          ? `${s.label} ${slot.value}: ${slot.how} (${slot.sources.join(", ")})`
          : `${s.label} ${choice[s.key]}: 사용자가 고침`;
      }).join(" / ");
      const feedback = await post<Feedback>("/api/feedback", {
        image: fromDataUrl(src),
        elements: sheet.elements.map((e) => e.name),
        how,
        order: choice,
      });
      replaceLoading({ from: "ai", kind: "feedback", feedback, choice });
    } catch (e) {
      replaceLoading({ from: "ai", kind: "error", text: e instanceof Error ? e.message : "결과를 비교하지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  const lastId = messages[messages.length - 1].id;


  function renderAi(m: AiMsg) {
    const isLast = m.id === lastId;
    switch (m.kind) {
      case "intro":
        return (
          <VStack className="g-bubble" gap={2}>
            <Text display="block">
              원하는 옷의 캡처나 그림, 말로 보내 주세요. 게임 New Order 화면에서 고를 칸을 골라 드려요.
            </Text>
            <Text type="supporting" display="block">
              자유 입력이 열리기 전에는 스타일, 소재, 모티프 4칸만 고를 수 있고 결과는 하루 뒤에 나와요. 예: 하얀 천사 같은
              상의, 반짝이는 별 장식
            </Text>
            {isLast && <Button label="캡처 없이 예시로 끝까지 해 보기" onClick={tryExample} />}
          </VStack>
        );
      case "loading":
        return (
          <VStack className="g-bubble">
            <Text color="secondary">{m.text}</Text>
          </VStack>
        );
      case "error":
        return <Banner status="error" title={m.text} />;
      case "pick": {
        const st = PICK_STEP[m.step];
        // 뺄 것 단계에서는 이미 꼭 넣기로 고른 요소를 보여 주지 않습니다.
        const shown = m.step === "avoid" ? m.elements.filter((n) => picks[n] !== "must") : m.elements;
        return (
          <GameCard label="PICK" title={st.title} no={st.no}>
            <Text type="supporting" display="block">
              {st.hint}
            </Text>
            <HStack gap={1} wrap="wrap">
              {shown.map((name) => {
                const on = picks[name] === m.step;
                return (
                  <button
                    key={name}
                    type="button"
                    className="g-pick"
                    data-pick={on ? m.step : undefined}
                    aria-pressed={on}
                    disabled={!isLast || busy}
                    onClick={() =>
                      setPicks((prev) => {
                        const next = { ...prev };
                        if (on) delete next[name];
                        else next[name] = m.step;
                        return next;
                      })
                    }
                  >
                    {on && m.step === "must" ? "✓ " : ""}
                    {name}
                  </button>
                );
              })}
            </HStack>
            {isLast && (
              <Button
                variant="primary"
                label={st.next}
                isDisabled={busy}
                onClick={() => finishStep(m.step, m.elements)}
              />
            )}
          </GameCard>
        );
      }
      case "ask":
        return (
          <GameCard label="QUESTION" title={m.question.ask} no={m.no}>
            <Text type="supporting" display="block">
              하나만 눌러 주세요. 고른 답에 맞춰 칸을 정해요.
            </Text>
            <HStack gap={1} wrap="wrap">
              {[...m.question.options.map((o) => o.label), NOT_SURE].map((label) => (
                <button
                  key={label}
                  type="button"
                  className="g-pick"
                  disabled={!isLast || busy}
                  onClick={() => answer(m.question, label)}
                >
                  {label}
                </button>
              ))}
            </HStack>
          </GameCard>
        );
      case "sheet": {
        const sh = m.sheet;
        const no = `#${String(messages.filter((x) => x.from === "ai" && x.kind === "sheet" && x.id <= m.id).length).padStart(2, "0")}`;
        return (
          <GameCard label="ORDER SHEET" title={m.example ? "예시 주문서예요" : "주문서가 준비됐어요"} no={no}>
            <Section
              end={
                <HStack gap={1}>
                  <span className="g-chip">{sh.itemType}</span>
                  <span className="g-chip">{sh.color}</span>
                </HStack>
              }
            >
              실루엣과 색
            </Section>
            <Dots />
            <Section>간단 지시</Section>
            <Grid gap={2} columns={2}>
              {SLOTS.map((s) => {
                const slot = sh.slots[s.key];
                const [tag, cls] = HOW_TAG[slot.how];
                return (
                  <VStack key={s.key} gap={0.5}>
                    <Text type="supporting">{GAME_LABEL[s.key]}</Text>
                    <HStack className="g-field" vAlign="center" gap={1.5}>
                      <span className="g-value">{slot.value}</span>
                      <span className={`g-how ${cls}`}>{tag}</span>
                    </HStack>
                  </VStack>
                );
              })}
            </Grid>
            {sh.keyword && (
              <>
                <Dots />
                <Section end={<span className="g-pixel">{`${sh.keyword.text.length}/${KEYWORD_MAX}`}</span>}>커스텀 키워드</Section>
                <VStack className="g-field" gap={0.5} style={{ padding: "8px 12px", borderRadius: 14 }}>
                  <span className="g-value" style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>
                    {sh.keyword.text}
                  </span>
                </VStack>
                <Text type="supporting" display="block">
                  {sh.keyword.ko}
                </Text>
              </>
            )}
            {SLOTS.filter((s) => s.key.startsWith("motif") && sh.slots[s.key].how === "분위기로 흡수").map((s) => (
              <Text key={s.key} type="supporting" display="block" color="secondary">
                {GAME_LABEL[s.key]} {sh.slots[s.key].value}는 원하는 요소에서 온 게 아니라 분위기로 고른 칸이에요. 결과에 무늬가 생길
                수 있어요.
              </Text>
            ))}
            <Dots />
            {sh.missing.length > 0 && (
              <Text display="block">
                <Text weight="bold">못 넣은 것</Text> {sh.missing.map((x) => x.element).join(", ")}
              </Text>
            )}
            <Button
              variant="ghost"
              size="sm"
              label={whyOpen === m.id ? "고른 이유 접기" : "고른 이유 보기"}
              onClick={() => setWhyOpen(whyOpen === m.id ? null : m.id)}
            />
            {whyOpen === m.id && (
              <VStack gap={2}>
                <Text type="supporting" display="block">
                  찾은 요소 {sh.elements.map((e) => e.name).join(", ")}
                </Text>
                {SLOTS.map((s) => (
                  <Text key={s.key} display="block">
                    <Text weight="bold">
                      {GAME_LABEL[s.key]} {sh.slots[s.key].value}
                    </Text>
                    : {sh.slots[s.key].reason}
                  </Text>
                ))}
                {sh.keyword && (
                  <Text display="block">
                    <Text weight="bold">커스텀 키워드</Text>: {sh.keyword.sources.join(", ")}을(를) 담았어요
                  </Text>
                )}
                {sh.missing.map((x) => (
                  <Text key={x.element} display="block" color="secondary">
                    <Text weight="bold">{x.element}</Text>: {x.why}
                  </Text>
                ))}
              </VStack>
            )}
            {isLast && (
              <HStack gap={2}>
                <Button
                  width="100%"
                  label="칸 고치기"
                  onClick={() => push({ from: "user", inputs: [], text: "칸을 고칠게요" }, { from: "ai", kind: "edit" })}
                />
                <Button
                  width="100%"
                  variant="primary"
                  label="주문표 받기"
                  onClick={() => choice && confirm(choice, "이대로 할게요")}
                />
              </HStack>
            )}
          </GameCard>
        );
      }
      case "edit":
        return (
          <GameCard label="EDIT ORDER" title="바꿀 칸만 고르세요">
            <Text type="supporting" display="block">
              게임 주문 화면과 같은 선택지만 있어요.
            </Text>
            {choice && sheet && (
              <Grid gap={3} columns={{ minWidth: 220 }}>
                <TextInput
                  label="종류"
                  value={choice.itemType}
                  isDisabled={!isLast}
                  onChange={(v) => setChoice({ ...choice, itemType: v })}
                />
                <TextInput
                  label="색"
                  value={choice.color}
                  isDisabled={!isLast}
                  onChange={(v) => setChoice({ ...choice, color: v })}
                />
                {SLOTS.map((s) => (
                  <Selector
                    key={s.key}
                    label={GAME_LABEL[s.key]}
                    description={`AI 추천: ${sheet.slots[s.key].value}`}
                    options={[...s.options]}
                    hasSearch={s.options.length > 12}
                    value={choice[s.key]}
                    isDisabled={!isLast}
                    onChange={(v) => setChoice({ ...choice, [s.key]: v })}
                  />
                ))}
                <TextArea
                  label="커스텀 키워드"
                  description={`영어나 일본어, ${KEYWORD_MAX}자 이내. 칸이 잠겨 있으면 비워 두세요. 지금 ${choice.keyword.length}자`}
                  value={choice.keyword}
                  rows={3}
                  isDisabled={!isLast}
                  status={keywordProblem(choice.keyword) ? { type: "warning", message: keywordProblem(choice.keyword)! } : undefined}
                  onChange={(v) => setChoice({ ...choice, keyword: v })}
                />
              </Grid>
            )}
            {isLast && choice && (
              <Button variant="primary" label="확정하고 주문표 받기" onClick={() => confirm(choice, "이렇게 확정할게요")} />
            )}
          </GameCard>
        );
      case "order":
        return (
          <GameCard label="ORDER LIST" title="게임에 이대로 입력하세요">
            <Text type="supporting" display="block">
              Item Maker의 New Order 화면에서 위에서부터 차례로 고릅니다.
            </Text>
            <VStack>
              {m.lines.map(([label, value], i) => (
                <HStack key={label} className="g-row" gap={3} vAlign="center">
                  <span className="g-pixel" style={{ width: 20 }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <Text type="supporting" style={{ width: 64 }}>
                    {label}
                  </Text>
                  <Text type="large" weight="bold">
                    {value}
                  </Text>
                </HStack>
              ))}
            </VStack>
            <Text type="supporting">
              {m.edited === 0 ? "AI 추천을 그대로 썼어요" : `AI 추천에서 ${m.edited}칸을 고쳤어요`}
            </Text>
            <Button
              label={copied === m.id ? "복사했어요" : "주문서 복사"}
              clickAction={async () => {
                await navigator.clipboard.writeText(m.lines.map(([l, v]) => `${l}: ${v}`).join("\n"));
                setCopied(m.id);
              }}
            />
            {isLast && (
              <>
                <Dots />
                <Text display="block">
                  하루 뒤 샘플이 나오면 캡처를 보내 주세요. 살리고 싶던 요소가 보이는지 보고, 다음 주문에서 바꿀 칸 하나를
                  알려 드릴게요. 확정에 AI 포인트를 쓰기 전에 확인하세요.
                </Text>
                <Button variant="primary" label="결과 샘플 캡처 보내기" onClick={() => resultRef.current?.click()} />
              </>
            )}
          </GameCard>
        );
      case "feedback": {
        const f = m.feedback;
        // 한 번에 한 칸만 바꿉니다. AI가 여러 칸을 골라도 첫 칸만 씁니다.
        const changes = SLOTS.filter((s) => f.next[s.key].change).slice(0, 1);
        return (
          <GameCard label="RESULT CHECK" title="샘플을 비교했어요">
            <Text display="block" weight="semibold">
              {f.summary}
            </Text>
            <Dots />
            <Section>보이는 요소 {f.seen.length}개</Section>
            {f.seen.map((e) => (
              <Text key={e.element} display="block">
                <span className="g-how g-how-direct g-el">{e.element}</span> {e.note}
              </Text>
            ))}
            <Section>안 보이는 요소 {f.notSeen.length}개</Section>
            {f.notSeen.map((e) => (
              <Text key={e.element} display="block">
                <span className="g-how g-how-mood g-el">{e.element}</span> <Text weight="semibold">{e.cause}</Text>: {e.note}
              </Text>
            ))}
            <Dots />
            <Section>다음 주문에서 바꿀 칸</Section>
            <Text type="supporting" display="block">
              결과가 하루 뒤에 나오니, 한 번에 한 칸만 바꿔야 무엇이 효과였는지 알 수 있어요.
            </Text>
            {changes.length === 0 && <Text color="secondary">지금 주문서를 그대로 두는 편이 나아요.</Text>}
            {changes.map((s) => (
              <Text key={s.key} display="block">
                <Text weight="semibold">
                  {GAME_LABEL[s.key]}: {m.choice[s.key]} → {f.next[s.key].to}
                </Text>{" "}
                {f.next[s.key].why}
              </Text>
            ))}
            {isLast && changes.length > 0 && (
              <Button
                variant="primary"
                label="제안대로 다음 주문서 만들기"
                onClick={() => {
                  const next = { ...m.choice };
                  for (const s of changes) next[s.key] = f.next[s.key].to;
                  setChoice(next);
                  push({ from: "user", inputs: [], text: "제안대로 바꿔 볼게요" }, { from: "ai", kind: "edit" });
                }}
              />
            )}
          </GameCard>
        );
      }
    }
  }

  return (
    <VStack height="100dvh">
      <HStack className="g-header" gap={2} vAlign="center" padding={3}>
        <Bot size={40} />
        <VStack style={{ flex: 1, minWidth: 0 }}>
          <span className="g-pixel">ORDER ROOM:</span>
          <Heading level={1} className="g-title">
            내 도감 주문서
          </Heading>
        </VStack>
        <HStack className="g-count" gap={1.5} vAlign="center" aria-label={`넣은 이미지 ${inputs.length}개, 최대 ${MAX_IMAGES}개`}>
          <span className="g-pixel">AI</span>
          <Text weight="bold">
            {inputs.length}/{MAX_IMAGES}
          </Text>
        </HStack>
      </HStack>
      <ChatLayout
        composer={
          <ChatComposer
            value={text}
            onChange={setText}
            onSubmit={send}
            isDisabled={busy}
            placeholder={inputs.length ? "살리고 싶은 점을 덧붙여도 돼요 (선택)" : "원하는 옷을 말로 써 주세요"}
            drawer={
              inputs.length > 0 ? (
                <ChatComposerDrawer>
                  <HStack gap={2}>
                    {inputs.map((input) => (
                      <Thumbnail
                        key={input.src}
                        src={input.src}
                        alt={input.label}
                        label={input.label}
                        showRemoveOn="always"
                        onRemove={() => setInputs(inputs.filter((x) => x.src !== input.src))}
                      />
                    ))}
                  </HStack>
                </ChatComposerDrawer>
              ) : undefined
            }
            headerActions={
              <HStack gap={1}>
                <Button
                  size="sm"
                  variant="ghost"
                  label="캡처"
                  isDisabled={inputs.length >= MAX_IMAGES}
                  onClick={() => fileRef.current?.click()}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  label="그리기"
                  isDisabled={inputs.length >= MAX_IMAGES}
                  onClick={() => setSheetOpen("draw")}
                />
                <Button size="sm" variant="ghost" label="북마크" onClick={() => setSheetOpen("bookmark")} />
              </HStack>
            }
            footerActions={
              <Selector size="sm" label="만들 부위" isLabelHidden options={[...PARTS]} value={part} onChange={setPart} />
            }
            sendButton={
              <Button
                size="sm"
                variant="primary"
                label="보내기"
                isDisabled={busy || (inputs.length === 0 && !text.trim())}
                onClick={() => send(text)}
              />
            }
          />
        }
      >
        <ChatMessageList>
          {messages.map((m) =>
            m.from === "user" ? (
              <ChatMessage key={m.id} sender="user">
                <ChatMessageBubble variant="ghost" metadata={m.part ? `만들 부위 ${m.part}` : undefined}>
                  <VStack gap={1.5} hAlign="end">
                    {m.inputs.length > 0 && <ItemCards inputs={m.inputs} />}
                    {(m.text || m.inputs.length > 0) && (
                      <VStack className="g-bubble g-bubble-me">
                        <Text>{m.text || "이 모습으로 주문서를 만들어 주세요"}</Text>
                      </VStack>
                    )}
                  </VStack>
                </ChatMessageBubble>
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} sender="assistant" name="주문서 도우미" avatar={<Bot />}>
                <ChatMessageBubble variant="ghost" width={m.kind === "intro" || m.kind === "loading" ? undefined : "100%"}>
                  {renderAi(m)}
                </ChatMessageBubble>
              </ChatMessage>
            ),
          )}
        </ChatMessageList>
      </ChatLayout>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={resultRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          compare(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <BottomSheet
        label="그려서 보여 주기"
        isOpen={sheetOpen === "draw"}
        onOpenChange={(o) => !o && setSheetOpen(null)}
        height="tall"
      >
        <VStack gap={3}>
          <Heading level={3}>그려서 보여 주기</Heading>
          <DrawPad
            onAdd={(src) => {
              addInputs([{ src, label: `그림 ${inputs.length + 1}` }]);
              setSheetOpen(null);
            }}
          />
        </VStack>
      </BottomSheet>
      <BottomSheet
        label="북마크 폴더"
        isOpen={sheetOpen === "bookmark"}
        onOpenChange={(o) => !o && setSheetOpen(null)}
        height="tall"
      >
        <VStack gap={3}>
          <Heading level={3}>북마크 폴더</Heading>
          <Bookmarks
            current={inputs}
            onPick={(item) => {
              addInputs([item]);
              setSheetOpen(null);
            }}
          />
        </VStack>
      </BottomSheet>
    </VStack>
  );
}
