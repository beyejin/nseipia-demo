"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Divider } from "@astryxdesign/core/Divider";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { Grid } from "@astryxdesign/core/Grid";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { EXAMPLE_INPUT, EXAMPLE_SHEET } from "@/lib/example";
import { SLOTS, type SlotKey } from "@/lib/options";
import type { OrderSheet } from "@/lib/schema";

type Step = "upload" | "review" | "edit" | "done";
type Choice = Record<SlotKey, string> & { color: string; itemType: string };

interface Row extends Record<string, unknown> {
  label: string;
  value: string;
  sources: string;
  reason: string;
}

// 큰 캡처를 1280px JPEG로 줄여 요청 크기를 Vercel 한도(4.5MB) 안에 둡니다.
async function toPayload(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { mediaType: "image/jpeg", data: dataUrl.split(",")[1] };
}

function initialChoice(sheet: OrderSheet): Choice {
  return {
    style: sheet.slots.style.value,
    material: sheet.slots.material.value,
    motif1: sheet.slots.motif1.value,
    motif2: sheet.slots.motif2.value,
    color: sheet.color,
    itemType: sheet.itemType,
  };
}

const CHOICE_KEYS: (keyof Choice)[] = ["itemType", "color", "style", "material", "motif1", "motif2"];

export default function Home() {
  const [step, setStep] = useState<Step>("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<OrderSheet | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [copied, setCopied] = useState(false);
  const [isExample, setIsExample] = useState(false);

  function selectFiles(next: File | File[] | null) {
    const list = (Array.isArray(next) ? next : next ? [next] : []).slice(0, 3);
    previews.forEach((url) => URL.revokeObjectURL(url));
    setFiles(list);
    setPreviews(list.map((f) => URL.createObjectURL(f)));
    setError(null);
  }

  async function generate() {
    setError(null);
    try {
      const images = await Promise.all(files.map(toPayload));
      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "알 수 없는 오류");
      setSheet(data as OrderSheet);
      setChoice(initialChoice(data as OrderSheet));
      setIsExample(false);
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "주문서를 만들지 못했습니다.");
    }
  }

  function restart() {
    selectFiles(null);
    setSheet(null);
    setChoice(null);
    setCopied(false);
    setIsExample(false);
    setStep("upload");
  }

  function showExample() {
    setError(null);
    setSheet(EXAMPLE_SHEET);
    setChoice(initialChoice(EXAMPLE_SHEET));
    setIsExample(true);
    setStep("review");
  }

  const stepIndex = { upload: 0, review: 1, edit: 2, done: 2 }[step];

  const original = sheet ? initialChoice(sheet) : null;
  const editedCount =
    original && choice ? CHOICE_KEYS.filter((k) => choice[k].trim() !== original[k]).length : 0;

  const orderLines = choice
    ? [
        ["종류", choice.itemType],
        ["색", choice.color],
        ...SLOTS.map((s) => [s.label, choice[s.key]]),
      ]
    : [];

  return (
    <Center axis="horizontal">
      <VStack gap={8} padding={4} paddingBlock={8} width="100%" maxWidth={680}>
        <VStack gap={3}>
          <Heading level={1}>내 도감 주문서</Heading>
          <Text type="large" display="block">
            좋아하는 아이템 캡처를 올리면, AI가 어울리는 새 옷의 AI 메이커 주문서를 써 줍니다.
          </Text>
          <Text color="secondary" display="block">
            날개·프릴 같은 디테일은 선택지에 없고 자유 입력도 잠겨 있어, 원하는 옷을 스타일·소재·모티프 4칸으로 옮기기 어렵습니다.
          </Text>
        </VStack>

        <Stepper activeStep={step === "done" ? 3 : stepIndex} label="진행 단계">
          <Step step={0} label="올리기" />
          <Step step={1} label="AI 주문서" />
          <Step step={2} label="고치기" />
        </Stepper>

        {isExample && step !== "upload" && (
          <Banner
            status="info"
            title="저장해 둔 실제 AI 결과 예시입니다"
            description="2026-12-10에 캡처 1장을 넣어 받은 결과입니다. 직접 올리면 새로 만듭니다."
          />
        )}

        {error && <Banner status="error" title={error} />}

        {step === "upload" && (
          <VStack gap={4}>
            <FileInput
              label="아이템 캡처"
              description="마음에 드는 아이템이 보이는 캡처 1~3장 (JPG·PNG·WEBP)"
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
            <Button
              variant="primary"
              size="lg"
              label="AI 주문서 만들기"
              isDisabled={files.length === 0}
              clickAction={generate}
            />
            <Text type="supporting">AI가 이미지를 읽는 데 20초 안팎 걸립니다.</Text>

            <Divider label="캡처가 없다면" />

            <Card padding={5}>
              <VStack gap={4}>
                <VStack gap={1}>
                  <Heading level={3}>이렇게 나옵니다</Heading>
                  <Text type="supporting">실제 캡처 1장으로 받은 AI 결과 (2026-12-10)</Text>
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
                <Button label="이 예시로 끝까지 해 보기" onClick={showExample} />
              </VStack>
            </Card>
          </VStack>
        )}

        {step === "review" && sheet && (
          <VStack gap={6}>
            <Heading level={2}>AI 주문서</Heading>

            <VStack gap={2}>
              <Heading level={3}>AI가 본 요소 {sheet.elements.length}개</Heading>
              <HStack gap={2} wrap="wrap">
                {sheet.elements.map((el) => (
                  <Token key={el.name} label={el.name} />
                ))}
              </HStack>
            </VStack>

            <VStack gap={2}>
              <Heading level={3}>추천 주문</Heading>
              <Table<Row>
                idKey="label"
                textOverflow="wrap"
                verticalAlign="top"
                columns={[
                  { key: "label", header: "칸", width: { type: "pixel", value: 88 } },
                  { key: "value", header: "AI 추천", width: { type: "pixel", value: 120 } },
                  { key: "sources", header: "근거 요소", width: { type: "pixel", value: 120 } },
                  { key: "reason", header: "이유" },
                ]}
                data={[
                  { label: "종류", value: sheet.itemType, sources: "", reason: "" },
                  { label: "색", value: sheet.color, sources: "", reason: "" },
                  ...SLOTS.map((s) => ({
                    label: s.label,
                    value: sheet.slots[s.key].value,
                    sources: sheet.slots[s.key].sources.join(", "),
                    reason: sheet.slots[s.key].reason,
                  })),
                ]}
              />
            </VStack>

            {sheet.missing.length > 0 && (
              <VStack gap={2}>
                <Heading level={3}>선택지로 옮기지 못한 요소</Heading>
                {sheet.missing.map((m) => (
                  <Text key={m.element} display="block">
                    <Text weight="semibold">{m.element}</Text> · {m.why}
                  </Text>
                ))}
              </VStack>
            )}

            <HStack gap={3}>
              <Button variant="primary" label="확인하고 고치기" onClick={() => setStep("edit")} />
              <Button label="처음으로" onClick={restart} />
            </HStack>
          </VStack>
        )}

        {step === "edit" && sheet && choice && (
          <VStack gap={5}>
            <Heading level={2}>확인하고 고치기</Heading>
            <Text color="secondary">마음에 안 드는 칸만 바꾸세요. 게임 화면과 같은 선택지만 있습니다.</Text>
            <TextInput
              label="종류"
              value={choice.itemType}
              onChange={(v) => setChoice({ ...choice, itemType: v })}
            />
            <TextInput
              label="색"
              value={choice.color}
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
                onChange={(v) => setChoice({ ...choice, [s.key]: v })}
              />
            ))}
            <Text type="supporting">AI 추천에서 고친 칸: {editedCount}개</Text>
            <HStack gap={3}>
              <Button variant="primary" label="확정" onClick={() => setStep("done")} />
              <Button label="AI 주문서로 돌아가기" onClick={() => setStep("review")} />
            </HStack>
          </VStack>
        )}

        {step === "done" && choice && (
          <VStack gap={5}>
            <Heading level={2}>게임에 이대로 입력하세요</Heading>
            <Card padding={6}>
              <VStack gap={3}>
                <Text type="supporting">Item Maker › Single Mode › New Order 화면에서 위에서부터 차례로 고릅니다</Text>
                <Divider />
                {orderLines.map(([label, value]) => (
                  <HStack key={label} gap={4} hAlign="between">
                    <Text color="secondary">{label}</Text>
                    <Text weight="semibold">{value}</Text>
                  </HStack>
                ))}
              </VStack>
            </Card>
            <Text type="supporting">
              {editedCount === 0 ? "AI 추천을 그대로 썼습니다" : `AI 추천에서 ${editedCount}칸을 고쳤습니다`}
            </Text>
            <HStack gap={3}>
              <Button
                variant="primary"
                label={copied ? "복사했습니다" : "주문서 복사"}
                clickAction={async () => {
                  await navigator.clipboard.writeText(
                    orderLines.map(([l, v]) => `${l}: ${v}`).join("\n"),
                  );
                  setCopied(true);
                }}
              />
              <Button label="고치러 돌아가기" onClick={() => setStep("edit")} />
              <Button variant="ghost" label="새로 만들기" onClick={restart} />
            </HStack>
          </VStack>
        )}
      </VStack>
    </Center>
  );
}
