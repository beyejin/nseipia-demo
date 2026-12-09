"use client";

import { Theme } from "@astryxdesign/core";
import { defineTheme } from "@astryxdesign/core/theme";

// 참고: luma.com(연회색 바탕 + 테두리 없는 흰 카드), litt.ly(모바일 폭 한 줄, 진한 분홍 꽉 찬 버튼)
const theme = defineTheme({
  name: "nseipia",
  color: { accent: "#C42F7C", neutralStyle: "neutral" },
  typography: {
    scale: { base: 15, ratio: 1.25 },
    heading: { family: "Jua", fallbacks: '"Apple SD Gothic Neo", sans-serif' },
    body: { family: "Pretendard Variable", fallbacks: '"Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif' },
  },
  tokens: {
    "--color-background-body": ["#F2F3F5", "#141416"],
    "--color-background-card": ["#FFFFFF", "#1E1E21"],
  },
  components: {
    card: { base: { borderWidth: "0", borderRadius: "16px" } },
  },
});

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={theme} mode="light">
      {children}
    </Theme>
  );
}
