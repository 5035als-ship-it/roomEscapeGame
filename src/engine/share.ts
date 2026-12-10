/**
 * 스포일러 없는 결과 공유: 방 번호·기록·힌트 수만 담은 글과 그림 카드.
 */
export interface ShareInfo {
  roomNo: string;
  roomTitle: string;
  time: string;
  hints: number;
  coop: boolean;
  difficulty?: number;
  url: string;
}

export function shareText(s: ShareInfo) {
  const stars = s.difficulty ? "🔒".repeat(s.difficulty) + "🔓" : "🔓";
  return [
    `🏚 H의 저택 ${s.roomNo} 「${s.roomTitle}」 탈출!${s.coop ? " 👥" : ""}`,
    `⏱ ${s.time} · 💡 힌트 ${s.hints}개`,
    stars,
    s.url,
  ].join("\n");
}

/** 1080×1080 결과 카드 그림 */
export async function shareImage(s: ShareInfo): Promise<Blob | null> {
  const c = document.createElement("canvas");
  c.width = c.height = 1080;
  const g = c.getContext("2d");
  if (!g) return null;
  // 밤하늘
  const bg = g.createLinearGradient(0, 0, 0, 1080);
  bg.addColorStop(0, "#1b2236");
  bg.addColorStop(1, "#07080c");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1080);
  g.fillStyle = "#f3e9c6";
  g.beginPath();
  g.arc(850, 200, 70, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#1b2236";
  g.beginPath();
  g.arc(822, 185, 66, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * 1080, Math.random() * 560, 2, 2);
  }
  // 저택 실루엣
  g.fillStyle = "#05060a";
  g.beginPath();
  g.moveTo(0, 1080);
  g.lineTo(0, 900);
  g.lineTo(200, 900);
  g.lineTo(200, 800);
  g.lineTo(300, 720);
  g.lineTo(400, 800);
  g.lineTo(470, 800);
  g.lineTo(470, 640);
  g.lineTo(540, 540);
  g.lineTo(610, 640);
  g.lineTo(610, 800);
  g.lineTo(680, 800);
  g.lineTo(780, 720);
  g.lineTo(880, 800);
  g.lineTo(880, 900);
  g.lineTo(1080, 900);
  g.lineTo(1080, 1080);
  g.closePath();
  g.fill();
  g.fillStyle = "#ffcb6b";
  for (const [x, y] of [[255, 830], [320, 830], [500, 700], [555, 700], [730, 830], [800, 830], [255, 900], [800, 900]]) g.fillRect(x, y, 30, 44);
  g.fillRect(520, 920, 40, 80);

  await document.fonts?.ready;
  g.textAlign = "center";
  g.fillStyle = "#d8c7a6";
  g.font = "600 34px 'Nanum Myeongjo', serif";
  g.fillText("방탈출 어드벤처 · H의 저택", 540, 130);
  g.fillStyle = "#f6e7b8";
  g.font = "800 96px 'Nanum Myeongjo', serif";
  g.fillText("탈출 성공!", 540, 270);
  g.font = "700 48px 'Nanum Myeongjo', serif";
  g.fillText(`${s.roomNo} 「${s.roomTitle}」`, 540, 360);
  g.fillStyle = "#fff";
  g.font = "800 120px system-ui, sans-serif";
  g.fillText(s.time, 540, 520);
  g.fillStyle = "#e0b354";
  g.font = "600 44px system-ui, sans-serif";
  g.fillText(`💡 힌트 ${s.hints}개${s.coop ? "  ·  👥 함께 탈출" : ""}`, 540, 600);
  g.fillStyle = "rgba(255,255,255,0.6)";
  g.font = "400 28px system-ui, sans-serif";
  g.fillText(s.url.replace(/^https?:\/\//, ""), 540, 1050);
  return new Promise((r) => c.toBlob((b) => r(b), "image/png"));
}

/** 공유 창 (지원하면 그림과 함께), 아니면 글을 복사하고 그림을 내려받는다 */
export async function shareResult(s: ShareInfo): Promise<"shared" | "copied" | "failed"> {
  const text = shareText(s);
  const blob = await shareImage(s).catch(() => null);
  const file = blob ? new File([blob], "h-mansion-escape.png", { type: "image/png" }) : null;
  try {
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ text, files: [file] });
      return "shared";
    }
    if (typeof navigator.share === "function") {
      await navigator.share({ text });
      return "shared";
    }
  } catch (err) {
    if ((err as Error).name === "AbortError") return "failed";
  }
  try {
    await navigator.clipboard.writeText(text);
    if (blob) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "h-mansion-escape.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    return "copied";
  } catch {
    return "failed";
  }
}
