import { useEffect, useRef, type RefObject } from "react";

interface RightFrameAmbientGlowProps {
  containerRef: RefObject<HTMLDivElement | null>;
  active: boolean;
  galleryVisible: boolean;
  activeStop: number;
  photoIdx: number;
}

const SAMPLE_W = 24;
const SAMPLE_H = 16;

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dw: number,
  dh: number,
) {
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  if (sw <= 0 || sh <= 0) return false;
  const srcAspect = sw / sh;
  const dstAspect = dw / dh;
  let sx = 0;
  let sy = 0;
  let cw = sw;
  let ch = sh;
  if (srcAspect > dstAspect) {
    cw = sh * dstAspect;
    sx = (sw - cw) * 0.5;
  } else {
    ch = sw / dstAspect;
    sy = (sh - ch) * 0.5;
  }
  ctx.drawImage(img, sx, sy, cw, ch, 0, 0, dw, dh);
  return true;
}

export function RightFrameAmbientGlow({
  containerRef,
  active,
  galleryVisible,
  activeStop,
  photoIdx,
}: RightFrameAmbientGlowProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasDrawnRef = useRef(false);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const sampleOnce = () => {
      if (document.hidden) return;
      const host = containerRef.current;
      if (!host) return;

      let drew = false;
      ctx.save();
      ctx.globalAlpha = hasDrawnRef.current ? 0.24 : 1.0;

      if (galleryVisible) {
        const img = host.querySelector<HTMLImageElement>(
          ".right-gallery-slide.is-active",
        );
        if (img && img.complete && img.naturalWidth > 0) {
          drew = drawCover(ctx, img, SAMPLE_W, SAMPLE_H);
        }
      } else {
        const glCanvas = host.querySelector<HTMLCanvasElement>(
          ".space-earth-viewport canvas",
        );
        if (glCanvas && glCanvas.width > 0 && glCanvas.height > 0) {
          try {
            ctx.drawImage(glCanvas, 0, 0, SAMPLE_W, SAMPLE_H);
            drew = true;
          } catch {
            drew = false;
          }
        }
      }

      ctx.restore();
      if (!drew) return;
      hasDrawnRef.current = true;

      try {
        const pixels = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let y = 0; y < SAMPLE_H; y++) {
          const isBottom = y >= SAMPLE_H - 5;
          for (let x = 0; x < SAMPLE_W; x++) {
            const isEdge = x < 4 || x >= SAMPLE_W - 4 || y < 3;
            const weight = isBottom ? 2.4 : isEdge ? 1.5 : 0.7;
            const i = (y * SAMPLE_W + x) * 4;
            const a = pixels[i + 3];
            if (a < 20) continue;
            rSum += pixels[i] * weight;
            gSum += pixels[i + 1] * weight;
            bSum += pixels[i + 2] * weight;
            wSum += weight;
          }
        }

        if (wSum > 0) {
          let r = rSum / wSum;
          let g = gSum / wSum;
          let b = bSum / wSum;
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          // Karanlık sahnelerde hafif parlaklık ve renk canlılığı desteği
          if (lum > 1 && lum < 85) {
            const lift = Math.min(2.2, 88 / Math.max(lum, 24));
            r = Math.min(255, r * lift);
            g = Math.min(255, g * lift);
            b = Math.min(255, b * lift);
          }
          host.style.setProperty(
            "--frame-ambient-color",
            `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`,
          );
        }
      } catch {
        // Cross-origin veya boş tampon durumunda sessizce geç
      }
    };

    sampleOnce();
    const timer = window.setInterval(sampleOnce, 180);
    return () => {
      window.clearInterval(timer);
    };
  }, [active, containerRef, galleryVisible, activeStop, photoIdx]);

  return (
    <canvas
      ref={canvasRef}
      width={SAMPLE_W}
      height={SAMPLE_H}
      className="right-ambient-canvas"
      aria-hidden="true"
    />
  );
}
