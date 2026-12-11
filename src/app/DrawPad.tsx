"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { VStack } from "@astryxdesign/core/VStack";

// 펜 색은 그림의 색을 AI가 읽으므로 실제 색 이름으로 둡니다.
const PENS: Record<string, string> = {
  검정: "#222222",
  빨강: "#e0393e",
  분홍: "#f07ab0",
  주황: "#f08a24",
  노랑: "#f2c230",
  초록: "#3aa55d",
  민트: "#5fd3c4",
  파랑: "#3a6fe0",
  보라: "#8a5ad8",
  갈색: "#8a5a3a",
  흰색: "#ffffff",
};

const SIZE = 480;

export function DrawPad({ onAdd }: { onAdd: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [pen, setPen] = useState("검정");
  const [isEmpty, setIsEmpty] = useState(true);

  function clear() {
    const ctx = ref.current!.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, SIZE, SIZE);
    setIsEmpty(true);
  }

  useEffect(clear, []);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE] as const;
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    ref.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = ref.current!.getContext("2d")!;
    ctx.strokeStyle = PENS[pen];
    ctx.lineWidth = pen === "흰색" ? 18 : 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(...point(e));
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = ref.current!.getContext("2d")!;
    ctx.lineTo(...point(e));
    ctx.stroke();
    setIsEmpty(false);
  }

  return (
    <VStack gap={3}>
      <Selector label="펜 색" description="흰색은 지우개로 씁니다" options={Object.keys(PENS)} value={pen} onChange={setPen} />
      <canvas
        ref={ref}
        width={SIZE}
        height={SIZE}
        aria-label="원하는 옷을 그리는 칸"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = false)}
        onPointerLeave={() => (drawing.current = false)}
        style={{
          width: "100%",
          aspectRatio: "1",
          touchAction: "none",
          borderRadius: "var(--radius-element)",
          border: "1px solid var(--color-border)",
          background: "#ffffff",
        }}
      />
      <HStack gap={2}>
        <Button width="100%" variant="ghost" label="다 지우기" onClick={clear} />
        <Button
          width="100%"
          label="이 그림 넣기"
          isDisabled={isEmpty}
          onClick={() => {
            onAdd(ref.current!.toDataURL("image/jpeg", 0.9));
            clear();
          }}
        />
      </HStack>
    </VStack>
  );
}
