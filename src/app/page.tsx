"use client";

import { useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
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
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { EXAMPLE_INPUT, EXAMPLE_SHEET } from "@/lib/example";
import { PARTS, SLOTS, type SlotKey } from "@/lib/options";
import type { Feedback, How, OrderSheet } from "@/lib/schema";
import { Bookmarks } from "./Bookmarks";
import { DrawPad } from "./DrawPad";

type Input = { src: string; label: string };
type Choice = Record<SlotKey, string> & { color: string; itemType: string };
type Line = [string, string];

// 대화에 쌓이는 말풍선. 버튼이 있는 말풍선은 맨 마지막일 때만 버튼을 보여 줍니다.
type NewMsg =
  | { from: "user"; inputs: Input[]; text: string; part?: string }
  | { from: "ai"; kind: "intro" }
  | { from: "ai"; kind: "loading"; text: string }
  | { from: "ai"; kind: "error"; text: string }
  | { from: "ai"; kind: "sheet"; sheet: OrderSheet; example: boolean }
  | { from: "ai"; kind: "edit" }
  | { from: "ai"; kind: "order"; lines: Line[]; edited: number }
  | { from: "ai"; kind: "feedback"; feedback: Feedback; choice: Choice };
type Msg = NewMsg & { id: number };
type AiMsg = Extract<Msg, { from: "ai" }>;

const CHOICE_KEYS: (keyof Choice)[] = ["itemType", "color", "style", "material", "motif1", "motif2"];

const HOW_COLOR: Record<How, "green" | "yellow" | "orange"> = {
  직접: "green",
  "가까운 선택지": "yellow",
  "분위기로 흡수": "orange",
};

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
  };
}

function SheetCard({ sheet }: { sheet: OrderSheet }) {
  return (
    <VStack gap={4}>
      <VStack gap={2}>
        <Text weight="semibold">원하는 모습에서 본 요소 {sheet.elements.length}개</Text>
        <HStack gap={1.5} wrap="wrap">
          {sheet.elements.map((el) => (
            <Token key={el.name} label={el.name} size="sm" />
          ))}
        </HStack>
      </VStack>
      <Grid gap={2} columns={{ minWidth: 220 }}>
        {SLOTS.map((s) => {
          const slot = sheet.slots[s.key];
          return (
            <Card key={s.key} padding={3}>
              <VStack gap={1.5}>
                <HStack gap={2} hAlign="between" vAlign="center">
                  <Text type="supporting">{s.label}</Text>
                  <Token label={slot.how} size="sm" color={HOW_COLOR[slot.how]} />
                </HStack>
                <Heading level={3} color="accent">
                  {slot.value}
                </Heading>
                <Text color="secondary" display="block">
                  {slot.reason}
                </Text>
              </VStack>
            </Card>
          );
        })}
      </Grid>
      {sheet.missing.length > 0 && (
        <VStack gap={1.5}>
          <Text weight="semibold">못 옮긴 요소 {sheet.missing.length}개</Text>
          <Text type="supporting">넣을 칸이 없거나 고른 부위 한 개에 들어갈 수 없어 이번 주문에는 빠집니다.</Text>
          {sheet.missing.map((m) => (
            <Text key={m.element} display="block">
              <Text weight="semibold">{m.element}</Text> · {m.why}
            </Text>
          ))}
        </VStack>
      )}
    </VStack>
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
  const nextId = useRef(1);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLInputElement>(null);

  const make = (m: NewMsg): Msg => ({ ...m, id: nextId.current++ });
  const push = (...ms: NewMsg[]) => setMessages((prev) => [...prev, ...ms.map(make)]);
  // "loading" 말풍선을 결과 말풍선으로 바꿉니다.
  const replaceLoading = (m: NewMsg) =>
    setMessages((prev) => [...prev.filter((x) => !(x.from === "ai" && x.kind === "loading")), make(m)]);

  function addInputs(next: Input[]) {
    setInputs((prev) => {
      const known = new Set(prev.map((i) => i.src));
      return [...prev, ...next.filter((i) => !known.has(i.src))].slice(0, 3);
    });
  }

  async function addFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, 3);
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
    push({ from: "user", inputs: sent, text: said, part }, { from: "ai", kind: "loading", text: "주문서를 쓰고 있어요…" });
    setInputs([]);
    setText("");
    setBusy(true);
    try {
      const images = sent.map((i) => fromDataUrl(i.src));
      openSheet(await post<OrderSheet>("/api/order", { images, text: said, part }), false);
    } catch (e) {
      replaceLoading({ from: "ai", kind: "error", text: e instanceof Error ? e.message : "주문서를 만들지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  function tryExample() {
    push({ from: "user", inputs: [], text: `예시로 해 볼게요: ${EXAMPLE_INPUT.join(" · ")}` });
    openSheet(EXAMPLE_SHEET, true);
  }

  function confirm(current: Choice, said: string) {
    const original = sheet ? initialChoice(sheet) : current;
    const edited = CHOICE_KEYS.filter((k) => current[k].trim() !== original[k]).length;
    const lines: Line[] = [
      ["종류", current.itemType],
      ["색", current.color],
      ...SLOTS.map((s): Line => [s.label, current[s.key]]),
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
          <ChatMessageBubble>
            <VStack gap={3}>
              <Text weight="semibold" display="block">
                안녕하세요! 원하는 아이템을 보여 주시면 AI 메이커 주문서로 옮겨 드려요.
              </Text>
              <Text display="block">
                자유 입력이 열리기 전에는 스타일·소재·모티프 4칸으로만 주문할 수 있고, 결과는 하루 뒤에 나와요. 칸마다 왜
                골랐는지, 무엇을 못 옮겼는지 함께 알려 드릴게요.
              </Text>
              <Text color="secondary" display="block">
                아래에서 캡처·그림·북마크를 넣거나, 사진 없이 말로만 써 주세요. 예: &ldquo;하얀 천사 같은 상의, 반짝이는 별
                장식&rdquo;
              </Text>
              {isLast && <Button label="캡처 없이 예시로 끝까지 해 보기" onClick={tryExample} />}
            </VStack>
          </ChatMessageBubble>
        );
      case "loading":
        return (
          <ChatMessageBubble>
            <Text color="secondary">{m.text}</Text>
          </ChatMessageBubble>
        );
      case "error":
        return (
          <ChatMessageBubble variant="ghost">
            <Banner status="error" title={m.text} />
          </ChatMessageBubble>
        );
      case "sheet":
        return (
          <ChatMessageBubble width="100%">
            <VStack gap={4}>
              <Text weight="semibold" display="block">
                새 {m.sheet.itemType} 주문서예요 · {m.sheet.color}
                {m.example && " (저장해 둔 실제 AI 결과 예시)"}
              </Text>
              <Text type="supporting" display="block">
                직접 옮긴 칸이 결과에 가장 잘 남고, 가까운 선택지나 분위기로 흡수한 칸은 약하게 나올 수 있어요.
              </Text>
              <SheetCard sheet={m.sheet} />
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
                    label="이대로 주문표"
                    onClick={() => choice && confirm(choice, "이대로 할게요")}
                  />
                </HStack>
              )}
            </VStack>
          </ChatMessageBubble>
        );
      case "edit":
        return (
          <ChatMessageBubble width="100%">
            <VStack gap={3}>
              <Text weight="semibold">마음에 안 드는 칸만 바꾸세요. 게임 주문 화면과 같은 선택지만 있어요.</Text>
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
                      label={s.label}
                      description={`AI 추천: ${sheet.slots[s.key].value}`}
                      options={[...s.options]}
                      hasSearch={s.options.length > 12}
                      value={choice[s.key]}
                      isDisabled={!isLast}
                      onChange={(v) => setChoice({ ...choice, [s.key]: v })}
                    />
                  ))}
                </Grid>
              )}
              {isLast && choice && (
                <Button variant="primary" label="확정하고 주문표 받기" onClick={() => confirm(choice, "이렇게 확정할게요")} />
              )}
            </VStack>
          </ChatMessageBubble>
        );
      case "order":
        return (
          <ChatMessageBubble width="100%">
            <VStack gap={3}>
              <VStack gap={1}>
                <Text weight="semibold">게임에 이대로 입력하세요</Text>
                <Text type="supporting">Item Maker › Single Mode › New Order 화면에서 위에서부터 차례로 고릅니다</Text>
              </VStack>
              <VStack gap={1.5}>
                {m.lines.map(([label, value], i) => (
                  <Card key={label} padding={3}>
                    <HStack gap={3} vAlign="center">
                      <Text type="supporting">{i + 1}</Text>
                      <Text weight="bold">{label}</Text>
                      <Text type="large" weight="bold" color="accent">
                        {value}
                      </Text>
                    </HStack>
                  </Card>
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
                <VStack gap={2}>
                  <Text display="block">
                    하루 뒤 샘플이 나오면 캡처를 보내 주세요. 살리고 싶던 요소가 보이는지 확인하고, 다음 주문에서 바꿀 칸 하나를
                    알려 드릴게요. 확정에 AI 포인트를 쓰기 전에 확인하세요.
                  </Text>
                  <Button variant="primary" label="결과 샘플 캡처 보내기" onClick={() => resultRef.current?.click()} />
                </VStack>
              )}
            </VStack>
          </ChatMessageBubble>
        );
      case "feedback": {
        const f = m.feedback;
        // 한 번에 한 칸만 바꿉니다. AI가 여러 칸을 골라도 첫 칸만 씁니다.
        const changes = SLOTS.filter((s) => f.next[s.key].change).slice(0, 1);
        return (
          <ChatMessageBubble width="100%">
            <VStack gap={3}>
              <Text display="block" weight="semibold">
                {f.summary}
              </Text>
              <VStack gap={1.5}>
                <Text weight="semibold">보이는 요소 {f.seen.length}개</Text>
                {f.seen.map((e) => (
                  <Text key={e.element} display="block">
                    <Token label={e.element} size="sm" color="green" /> {e.note}
                  </Text>
                ))}
              </VStack>
              <VStack gap={1.5}>
                <Text weight="semibold">안 보이는 요소 {f.notSeen.length}개</Text>
                {f.notSeen.map((e) => (
                  <Text key={e.element} display="block">
                    <Token label={e.element} size="sm" color="red" /> <Text weight="semibold">{e.cause}</Text> · {e.note}
                  </Text>
                ))}
              </VStack>
              <VStack gap={1.5}>
                <Text weight="semibold">다음 주문에서 바꿀 칸</Text>
                <Text type="supporting">결과가 하루 뒤에 나오니, 한 번에 한 칸만 바꿔야 무엇이 효과였는지 알 수 있어요.</Text>
                {changes.length === 0 && <Text color="secondary">지금 주문서를 그대로 두는 편이 나아요.</Text>}
                {changes.map((s) => (
                  <Text key={s.key} display="block">
                    <Text weight="semibold">
                      {s.label}: {m.choice[s.key]} → {f.next[s.key].to}
                    </Text>{" "}
                    · {f.next[s.key].why}
                  </Text>
                ))}
              </VStack>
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
            </VStack>
          </ChatMessageBubble>
        );
      }
    }
  }

  return (
    <VStack height="100dvh">
      <ChatLayout
        composer={
          <ChatComposer
            value={text}
            onChange={setText}
            onSubmit={send}
            isDisabled={busy}
            placeholder={inputs.length ? "살리고 싶은 점을 덧붙여도 돼요 (선택)" : "원하는 아이템을 말로 써 주세요"}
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
                  isDisabled={inputs.length >= 3}
                  onClick={() => fileRef.current?.click()}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  label="그리기"
                  isDisabled={inputs.length >= 3}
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
          <VStack gap={1} hAlign="center" paddingBlock={4}>
            <Heading level={1} color="accent">
              내 도감 주문서
            </Heading>
            <Text type="supporting">원하는 아이템을 AI 메이커 주문서로</Text>
          </VStack>
          {messages.map((m) =>
            m.from === "user" ? (
              <ChatMessage key={m.id} sender="user">
                {m.inputs.length > 0 && (
                  <ChatMessageBubble variant="ghost">
                    <HStack gap={2} hAlign="end">
                      {m.inputs.map((input) => (
                        <Thumbnail key={input.src} src={input.src} alt={input.label} label={input.label} />
                      ))}
                    </HStack>
                  </ChatMessageBubble>
                )}
                {(m.text || m.part) && (
                  <ChatMessageBubble metadata={m.part ? `만들 부위: ${m.part}` : undefined}>
                    {m.text || "이 모습으로 주문서를 만들어 주세요"}
                  </ChatMessageBubble>
                )}
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} sender="assistant" name="도감 도우미">
                {renderAi(m)}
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
