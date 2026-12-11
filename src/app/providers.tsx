"use client";

import { Theme } from "@astryxdesign/core";
import { defineTheme } from "@astryxdesign/core/theme";

// 포케유니 AI 메이커 화면에 맞춤: 라벤더 버튼, 굵은 고딕 제목. 모눈 바탕과 민트는 game.css
const theme = defineTheme({
  name: "nseipia",
  color: { accent: "#5560DD", neutralStyle: "neutral" },
  typography: {
    scale: { base: 15, ratio: 1.25 },
    heading: { family: "Pretendard Variable", fallbacks: '"Apple SD Gothic Neo", "Noto Sans KR", sans-serif' },
    body: { family: "Pretendard Variable", fallbacks: '"Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif' },
  },
  tokens: {
    "--color-background-body": ["#F8F9FB", "#141416"],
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
