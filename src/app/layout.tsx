import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import type { Metadata, Viewport } from "next";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "내 도감 주문서",
  description: "마음에 드는 아이템으로 AI 아이템 메이커 주문서를 만들어 줍니다",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&display=swap" />
      </head>
      <body style={{ background: "var(--color-background-body)" }}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
