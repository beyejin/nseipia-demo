"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { EXAMPLE_DATE, EXAMPLE_INPUT, EXAMPLE_SHEET } from "@/lib/example";
import { PARTS, SLOTS, type SlotKey } from "@/lib/options";
import type { Feedback, How, OrderSheet } from "@/lib/schema";

type Screen = "upload" | "review" | "edit" | "done";
type Choice = Record<SlotKey, string> & { color: string; itemType: string };

const CHOICE_KEYS: (keyof Choice)[] = ["itemType", "color", "style", "material", "motif1", "motif2"];

// 큰 캡처를 1280px JPEG로 줄여 요청 크기를 Vercel 한도(4.5MB) 안에 둡니다.
async function toPayload(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { mediaType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.85).split(",")[1] };
}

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

const HOW_COLOR: Record<How, "green" | "yellow" | "orange"> = {
  직접: "green",
  "가까운 선택지": "yellow",
  "분위기로 흡수": "orange",
};

function Wave() {
  return (
    <Center axis="horizontal">
      <Text color="secondary" aria-hidden>
        ∿∿∿∿∿
      </Text>
    </Center>
  );
}

function toList(next: File | File[] | null) {
  return Array.isArray(next) ? next : next ? [next] : [];
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [part, setPart] = useState<string>("상의");
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [isExample, setIsExample] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  function selectFiles(next: File | File[] | null) {
    const list = toList(next).slice(0, 3);
    previews.forEach((url) => URL.revokeObjectURL(url));
    setFiles(list);
    setPreviews(list.map((f) => URL.createObjectURL(f)));
    setError(null);
  }

  function openSheet(next: OrderSheet, example: boolean) {
    setSheet(next);
    setChoice(initialChoice(next));
    setIsExample(example);
    setFeedback(null);
    setResultFile(null);
    setScreen("review");
  }

  async function generate() {
    setError(null);
    try {
      const images = await Promise.all(files.map(toPayload));
      openSheet(await post<OrderSheet>("/api/order", { images, part }), false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "주문서를 만들지 못했습니다.");
    }
  }

  async function compare() {
    if (!resultFile || !sheet || !choice) return;
    setError(null);
    try {
      const image = await toPayload(resultFile);
      const elements = sheet.elements.map((e) => e.name);
      const how = SLOTS.map((s) => {
        const slot = sheet.slots[s.key];
        return choice[s.key] === slot.value
          ? `${s.label} ${slot.value}: ${slot.how} (${slot.sources.join(", ")})`
          : `${s.label} ${choice[s.key]}: 사용자가 고침`;
      }).join(" / ");
      setFeedback(await post<Feedback>("/api/feedback", { image, elements, how, order: choice }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "결과를 비교하지 못했습니다.");
    }
  }

  function applySuggestions() {
    if (!feedback || !choice) return;
    const next = { ...choice };
    for (const s of changes) next[s.key] = feedback.next[s.key].to;
    setChoice(next);
    setCopied(false);
    setScreen("edit");
  }

  function restart() {
    selectFiles(null);
    setSheet(null);
    setChoice(null);
    setIsExample(false);
    setFeedback(null);
    setResultFile(null);
    setCopied(false);
    setScreen("upload");
  }

  const original = sheet ? initialChoice(sheet) : null;
  const editedCount =
    original && choice ? CHOICE_KEYS.filter((k) => choice[k].trim() !== original[k]).length : 0;
  const orderLines: [string, string][] = choice
    ? [["종류", choice.itemType], ["색", choice.color], ...SLOTS.map((s): [string, string] => [s.label, choice[s.key]])]
    : [];
  const stepIndex = { upload: 0, review: 1, edit: 2, done: 3 }[screen];
  // 한 번에 한 칸만 바꿉니다. AI가 여러 칸을 골라도 첫 칸만 씁니다.
  const changes = feedback ? SLOTS.filter((s) => feedback.next[s.key].change).slice(0, 1) : [];

  return (
    <Center axis="horizontal">
      <VStack gap={6} padding={4} paddingBlock={6} width="100%" maxWidth={520}>
        <Card variant="pink" padding={6}>
          <VStack gap={3} hAlign="center">
            <Heading level={1} color="accent">
              내 도감 주문서
            </Heading>
            <Text type="large" weight="semibold" display="block" justify="center">
              마음에 드는 아이템을 보여 주면, AI가 AI 메이커 주문서로 옮기고 무엇을 못 옮겼는지 알려 줍니다.
            </Text>
            <Text color="secondary" display="block" justify="center">
              자유 입력이 열리기 전에는 원하는 옷을 정해진 선택지 4칸으로만 주문할 수 있고, 결과는 하루 뒤에 나옵니다.
              결과가 오면 무엇이 왜 빠졌는지 짚고 다음에 바꿀 칸 하나를 알려 줍니다.
            </Text>
          </VStack>
        </Card>

        <Stepper activeStep={stepIndex} label="진행 단계">
          <Step step={0} label="올리기" />
          <Step step={1} label="AI 주문서" />
          <Step step={2} label="고치기" />
          <Step step={3} label="주문·비교" />
        </Stepper>

        {error && <Banner status="error" title={error} />}

        {screen !== "upload" && (
          <VStack gap={2}>
            <Text type="label">올린 아이템</Text>
            {isExample ? (
              <Text color="secondary">{EXAMPLE_INPUT.join(" · ")} (저장해 둔 실제 AI 결과 예시)</Text>
            ) : (
              <HStack gap={3}>
                {previews.map((src, i) => (
                  <Thumbnail key={src} src={src} alt={`올린 아이템 ${i + 1}`} label={files[i]?.name} />
                ))}
              </HStack>
            )}
          </VStack>
        )}

        {screen === "upload" && (
          <VStack gap={5}>
            <FileInput
              label="원하는 아이템 사진"
              description="원하는 아이템과 가까운 사진, 또는 마음에 들어 모아 둔 아이템 캡처 1~3장. 여러 개가 보이면 원하는 아이템에 표시해 주세요."
              mode="dropzone"
              placeholder="눌러서 고르거나 끌어다 놓으세요"
              accept="image/*"
              isMultiple
              maxFiles={3}
              maxSize={15 * 1024 * 1024}
              value={files}
              onChange={selectFiles}
            />
            {previews.length > 0 && (
              <HStack gap={3}>
                {previews.map((src, i) => (
                  <Thumbnail key={src} src={src} alt={`올린 아이템 ${i + 1}`} label={files[i]?.name} />
                ))}
              </HStack>
            )}
            <Selector
              label="만들 부위"
              description="뽑고 싶은 아이템의 부위 (사진 속 다른 부위 요소는 못 옮긴 요소로 빠집니다)"
              options={[...PARTS]}
              value={part}
              onChange={setPart}
            />
            <VStack gap={2}>
              <Button
                variant="primary"
                size="lg"
                width="100%"
                label="AI 주문서 만들기"
                isDisabled={files.length === 0}
                clickAction={generate}
              />
              <Text type="supporting">AI가 이미지를 읽는 데 20초 안팎 걸립니다.</Text>
            </VStack>

            <Wave />

            <Card padding={5}>
              <VStack gap={4}>
                <VStack gap={1}>
                  <Heading level={3}>캡처가 없다면, 이렇게 나옵니다</Heading>
                  <Text type="supporting">실제 캡처 1장으로 받은 AI 결과 ({EXAMPLE_DATE})</Text>
                </VStack>
                <Grid gap={5} columns={{ minWidth: 220 }}>
                  <VStack gap={2}>
                    <Text weight="semibold">올린 아이템</Text>
                    {EXAMPLE_INPUT.map((item) => (
                      <Text key={item} color="secondary" display="block">
                        {item}
                      </Text>
                    ))}
                  </VStack>
                  <VStack gap={2}>
                    <Text weight="semibold">AI 주문서</Text>
                    {SLOTS.map((s) => (
                      <HStack key={s.key} gap={3} hAlign="between">
                        <Text color="secondary">{s.label}</Text>
                        <Text weight="semibold">{EXAMPLE_SHEET.slots[s.key].value}</Text>
                      </HStack>
                    ))}
                  </VStack>
                </Grid>
                <Button width="100%" label="이 예시로 끝까지 해 보기" onClick={() => openSheet(EXAMPLE_SHEET, true)} />
              </VStack>
            </Card>
          </VStack>
        )}

        {screen === "review" && sheet && (
          <VStack gap={6}>
            <VStack gap={2}>
              <Heading level={2}>AI가 본 요소 {sheet.elements.length}개</Heading>
              <HStack gap={2} wrap="wrap">
                {sheet.elements.map((el) => (
                  <Token key={el.name} label={el.name} />
                ))}
              </HStack>
            </VStack>

            <VStack gap={3}>
              <Heading level={2}>
                새 {sheet.itemType} 주문서 · {sheet.color}
              </Heading>
              <Text type="supporting">
                칸마다 요소를 어떻게 옮겼는지 표시합니다. 직접 옮긴 칸이 결과에 가장 잘 남고, 가까운 선택지나 분위기로
                흡수한 칸은 약하게 나올 수 있습니다.
              </Text>
              <Grid gap={3} columns={{ minWidth: 280 }}>
                {SLOTS.map((s) => {
                  const slot = sheet.slots[s.key];
                  return (
                    <Card key={s.key} padding={4}>
                      <VStack gap={2}>
                        <HStack gap={2} hAlign="between" vAlign="center">
                          <Text type="supporting">{s.label}</Text>
                          <Token label={slot.how} size="sm" color={HOW_COLOR[slot.how]} />
                        </HStack>
                        <Heading level={3} color="accent">
                          {slot.value}
                        </Heading>
                        <HStack gap={1.5} wrap="wrap">
                          {slot.sources.map((src) => (
                            <Token key={src} label={src} size="sm" color="pink" />
                          ))}
                        </HStack>
                        <Text color="secondary" display="block">
                          {slot.reason}
                        </Text>
                      </VStack>
                    </Card>
                  );
                })}
              </Grid>
            </VStack>

            {sheet.missing.length > 0 && (
              <VStack gap={2}>
                <HStack gap={2} vAlign="center">
                  <Heading level={3}>못 옮긴 요소</Heading>
                  <Token label="못 옮김" size="sm" color="gray" />
                </HStack>
                <Text type="supporting">넣을 칸이 없거나 고른 부위 한 개에 들어갈 수 없어 이번 주문에는 빠집니다.</Text>
                {sheet.missing.map((m) => (
                  <Text key={m.element} display="block">
                    <Text weight="semibold">{m.element}</Text> · {m.why}
                  </Text>
                ))}
              </VStack>
            )}

            <VStack gap={2}>
              <Button variant="primary" size="lg" width="100%" label="확인하고 고치기" onClick={() => setScreen("edit")} />
              <Button variant="ghost" width="100%" label="처음으로" onClick={restart} />
            </VStack>
          </VStack>
        )}

        {screen === "edit" && sheet && choice && (
          <VStack gap={5}>
            <Heading level={2}>마음에 안 드는 칸만 바꾸세요</Heading>
            <Text color="secondary">게임 주문 화면과 같은 선택지만 있습니다.</Text>
            <Grid gap={4} columns={{ minWidth: 260 }}>
              <TextInput label="종류" value={choice.itemType} onChange={(v) => setChoice({ ...choice, itemType: v })} />
              <TextInput label="색" value={choice.color} onChange={(v) => setChoice({ ...choice, color: v })} />
              {SLOTS.map((s) => (
                <Selector
                  key={s.key}
                  label={s.label}
                  description={`AI 추천: ${sheet.slots[s.key].value}`}
                  options={[...s.options]}
                  hasSearch={s.options.length > 12}
                  value={choice[s.key]}
                  onChange={(v) => setChoice({ ...choice, [s.key]: v })}
                />
              ))}
            </Grid>
            <Text type="supporting">
              {editedCount === 0 ? "아직 AI 추천 그대로입니다" : `AI 추천에서 ${editedCount}칸을 고쳤습니다`}
            </Text>
            <VStack gap={2}>
              <Button
                variant="primary"
                size="lg"
                width="100%"
                label="확정"
                onClick={() => {
                  setFeedback(null);
                  setResultFile(null);
                  setScreen("done");
                }}
              />
              <Button variant="ghost" width="100%" label="AI 주문서로 돌아가기" onClick={() => setScreen("review")} />
            </VStack>
          </VStack>
        )}

        {screen === "done" && choice && (
          <VStack gap={8}>
            <VStack gap={4}>
              <VStack gap={1}>
                <Heading level={2}>게임에 이대로 입력하세요</Heading>
                <Text type="supporting">Item Maker › Single Mode › New Order 화면에서 위에서부터 차례로 고릅니다</Text>
              </VStack>
              <VStack gap={2}>
                {orderLines.map(([label, value], i) => (
                  <HStack key={label} gap={3} vAlign="center">
                    <VStack gap={0} width={76}>
                      <Text weight="bold">{label}</Text>
                      <Text type="supporting">{i + 1}번째</Text>
                    </VStack>
                    <Card padding={4} width="100%">
                      <Text type="large" weight="bold">
                        {value}
                      </Text>
                    </Card>
                  </HStack>
                ))}
              </VStack>
              <Text type="supporting">
                {editedCount === 0 ? "AI 추천을 그대로 썼습니다" : `AI 추천에서 ${editedCount}칸을 고쳤습니다`}
              </Text>
              <VStack gap={2}>
                <Button
                  variant="primary"
                  size="lg"
                  width="100%"
                  label={copied ? "복사했습니다" : "주문서 복사"}
                  clickAction={async () => {
                    await navigator.clipboard.writeText(orderLines.map(([l, v]) => `${l}: ${v}`).join("\n"));
                    setCopied(true);
                  }}
                />
                <HStack gap={2}>
                  <Button width="100%" label="고치러 돌아가기" onClick={() => setScreen("edit")} />
                  <Button width="100%" variant="ghost" label="새로 만들기" onClick={restart} />
                </HStack>
              </VStack>
            </VStack>

            <Wave />

            <VStack gap={4}>
              <VStack gap={1}>
                <Heading level={2}>샘플이 나오면 비교해 보세요</Heading>
                <Text color="secondary" display="block">
                  게임에서 받은 샘플 캡처를 올리면, 살리고 싶던 요소가 보이는지 확인하고 다음 주문에서 바꿀 칸을
                  알려 줍니다. 확정에 AI 포인트를 쓰기 전에 확인하세요.
                </Text>
              </VStack>
              <FileInput
                label="결과 샘플 캡처"
                mode="dropzone"
                placeholder="눌러서 고르거나 끌어다 놓으세요"
                accept="image/*"
                maxSize={15 * 1024 * 1024}
                value={resultFile}
                onChange={(f) => {
                  setResultFile(toList(f)[0] ?? null);
                  setFeedback(null);
                }}
              />
              <Button width="100%" size="lg" label="결과 비교하기" isDisabled={!resultFile} clickAction={compare} />

              {feedback && (
                <VStack gap={5}>
                  <Text type="large" display="block">
                    {feedback.summary}
                  </Text>
                  <Grid gap={4} columns={{ minWidth: 260 }}>
                    <VStack gap={2}>
                      <Text weight="semibold">보이는 요소 {feedback.seen.length}개</Text>
                      {feedback.seen.map((e) => (
                        <Text key={e.element} display="block">
                          <Token label={e.element} size="sm" color="green" /> {e.note}
                        </Text>
                      ))}
                    </VStack>
                    <VStack gap={2}>
                      <Text weight="semibold">안 보이는 요소 {feedback.notSeen.length}개</Text>
                      {feedback.notSeen.map((e) => (
                        <Text key={e.element} display="block">
                          <Token label={e.element} size="sm" color="red" /> <Text weight="semibold">{e.cause}</Text> ·{" "}
                          {e.note}
                        </Text>
                      ))}
                    </VStack>
                  </Grid>
                  <VStack gap={2}>
                    <Heading level={3}>다음 주문에서 바꿀 칸</Heading>
                    <Text type="supporting">결과가 하루 뒤에 나오므로, 한 번에 한 칸만 바꿔야 무엇이 효과였는지 알 수 있습니다.</Text>
                    {changes.length === 0 && <Text color="secondary">지금 주문서를 그대로 두는 편이 낫습니다.</Text>}
                    {changes.map((s) => (
                      <Text key={s.key} display="block">
                        <Text weight="semibold">
                          {s.label}: {choice[s.key]} → {feedback.next[s.key].to}
                        </Text>{" "}
                        · {feedback.next[s.key].why}
                      </Text>
                    ))}
                  </VStack>
                  {changes.length > 0 && (
                    <Button variant="primary" size="lg" width="100%" label="제안대로 다음 주문서 만들기" onClick={applySuggestions} />
                  )}
                </VStack>
              )}
            </VStack>
          </VStack>
        )}
      </VStack>
    </Center>
  );
}
