"use client";

import { Theme } from "@astryxdesign/core";
import { defineTheme } from "@astryxdesign/core/theme";

const theme = defineTheme({
  name: "nseipia",
  color: { accent: "#B4365A", neutralStyle: "neutral" },
  typography: {
    scale: { base: 15, ratio: 1.25 },
    heading: { family: "AppleMyungjo", fallbacks: '"Nanum Myeongjo", "Noto Serif KR", serif' },
    body: { family: "Apple SD Gothic Neo", fallbacks: '"Noto Sans KR", system-ui, sans-serif' },
  },
});

export function Providers({ children }: { children: React.ReactNode }) {
  return <Theme theme={theme}>{children}</Theme>;
}
