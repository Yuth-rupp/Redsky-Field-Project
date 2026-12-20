import React, { useEffect, useRef } from 'react';
import styles from './LogCanvas.module.css';

export interface HeroMotionValues {
  zoom: number;
  pixel: number;
}

interface LogCanvasProps {
  bare: ImageBitmap | null;
  moss: ImageBitmap | null;
  motionRef: React.MutableRefObject<HeroMotionValues>;
  heroRef: React.RefObject<HTMLElement | null>;
}

interface Stamp {
  x: number;
  y: number;
  strength: number;
  born: number; // seconds
}

interface LayoutMetrics {
  heroW: number;
  heroH: number;
  dpr: number;
  unit: number;
  clipX: number;
  clipY: number;
  clipW: number;
  clipH: number;
  imgX: number;
  imgY: number;
  imgW: number;
  imgH: number;
}

export const LogCanvas: React.FC<LogCanvasProps> = ({
  bare,
  moss,
  motionRef,
  heroRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clipProbeRef = useRef<HTMLDivElement>(null);
  const imageProbeRef = useRef<HTMLDivElement>(null);
  const unitProbeRef = useRef<HTMLDivElement>(null);

  const bitmapsRef = useRef<{ bare: ImageBitmap | null; moss: ImageBitmap | null }>({
    bare,
    moss,
  });
  bitmapsRef.current.bare = bare;
  bitmapsRef.current.moss = moss;

  useEffect(() => {
    const canvas = canvasRef.current;
    const clipProbe = clipProbeRef.current;
    const imageProbe = imageProbeRef.current;
    const unitProbe = unitProbeRef.current;
    const heroEl = heroRef.current;
    if (!canvas || !clipProbe || !imageProbe || !unitProbe || !heroEl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mask = document.createElement('canvas');
    const maskCtx = mask.getContext('2d');
    const layer = document.createElement('canvas');
    const layerCtx = layer.getContext('2d');
    const scene = document.createElement('canvas');
    const sceneCtx = scene.getContext('2d');
    const pixelBuf = document.createElement('canvas');
    const pixelBufCtx = pixelBuf.getContext('2d');
    const brush = document.createElement('canvas');
    const brushCtx = brush.getContext('2d');

    if (!maskCtx || !layerCtx || !sceneCtx || !pixelBufCtx || !brushCtx) return;

    const metrics: LayoutMetrics = {
      heroW: 1,
      heroH: 1,
      dpr: 1,
      unit: 1,
      clipX: 0,
      clipY: 0,
      clipW: 1,
      clipH: 1,
      imgX: 0,
      imgY: 0,
      imgW: 1,
      imgH: 1,
    };

    let currentBrushRadius = 0;

    const rebuildBrush = (radiusCss: number) => {
      const r = Math.max(2, Math.round(radiusCss * 0.5));
      if (r === currentBrushRadius) return r;
      currentBrushRadius = r;
      brush.width = r * 2;
      brush.height = r * 2;
      brushCtx.clearRect(0, 0, r * 2, r * 2);
      const grad = brushCtx.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, '#000');
      grad.addColorStop(0.45, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      brushCtx.fillStyle = grad;
      brushCtx.fillRect(0, 0, r * 2, r * 2);
      return r;
    };

    const measure = () => {
      const heroRect = heroEl.getBoundingClientRect();
      const clipRect = clipProbe.getBoundingClientRect();
      const imgRect = imageProbe.getBoundingClientRect();
      const unitRect = unitProbe.getBoundingClientRect();

      const heroW = Math.max(1, heroRect.width);
      const heroH = Math.max(1, heroRect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const unit = Math.max(0.25, unitRect.width / 100);

      metrics.heroW = heroW;
      metrics.heroH = heroH;
      metrics.dpr = dpr;
      metrics.unit = unit;
      metrics.clipX = clipRect.left - heroRect.left;
      metrics.clipY = clipRect.top - heroRect.top;
      metrics.clipW = clipRect.width;
      metrics.clipH = clipRect.height;
      metrics.imgX = imgRect.left - heroRect.left;
      metrics.imgY = imgRect.top - heroRect.top;
      metrics.imgW = imgRect.width;
      metrics.imgH = imgRect.height;

      const backingW = Math.max(1, Math.round(heroW * dpr));
      const backingH = Math.max(1, Math.round(heroH * dpr));
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
      if (layer.width !== backingW || layer.height !== backingH) {
        layer.width = backingW;
        layer.height = backingH;
      }
      if (scene.width !== backingW || scene.height !== backingH) {
        scene.width = backingW;
        scene.height = backingH;
      }

      const maskW = Math.max(1, Math.ceil(heroW * 0.5));
      const maskH = Math.max(1, Math.ceil(heroH * 0.5));
      if (mask.width !== maskW || mask.height !== maskH) {
        mask.width = maskW;
        mask.height = maskH;
      }

      rebuildBrush(240 * unit);
    };

    measure();

    const ro = new ResizeObserver(() => {
      measure();
    });
    ro.observe(heroEl);
    ro.observe(clipProbe);
    ro.observe(imageProbe);
    ro.observe(unitProbe);

    // M3 Stamp-based exponential decay state
    let stamps: Stamp[] = [];
    let pointerInside = false;
    let hasPath = false;
    let px = 0;
    let py = 0;
    let lastX = 0;
    let lastY = 0;
    let travel = 0;
    let lastMoveMs = 0;
    let lastRestStampMs = 0;

    const recordPointerMove = (clientX: number, clientY: number) => {
      const heroRect = heroEl.getBoundingClientRect();
      const nextX = clientX - heroRect.left;
      const nextY = clientY - heroRect.top;
      const nowMs = performance.now();
      const nowSec = nowMs / 1000;

      pointerInside = true;
      lastMoveMs = nowMs;
      lastRestStampMs = nowMs;

      const RADIUS = 240 * metrics.unit;
      const step = Math.max(2, RADIUS * 0.12);

      if (!hasPath) {
        hasPath = true;
        px = nextX;
        py = nextY;
        lastX = nextX;
        lastY = nextY;
        travel = 0;
        stamps.push({ x: nextX, y: nextY, strength: 0.5, born: nowSec });
        return;
      }

      px = nextX;
      py = nextY;
      const dx = px - lastX;
      const dy = py - lastY;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        for (let d = step - travel; d <= dist; d += step) {
          stamps.push({
            x: lastX + (dx * d) / dist,
            y: lastY + (dy * d) / dist,
            strength: 0.5,
            born: nowSec,
          });
        }
        travel = (travel + dist) % step;
        lastX = px;
        lastY = py;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      recordPointerMove(e.clientX, e.clientY);
    };

    const onMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        pointerInside = false;
        hasPath = false;
        travel = 0;
      }
    };

    const onWindowBlur = () => {
      pointerInside = false;
      hasPath = false;
      travel = 0;
    };

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      hasPath = false;
      recordPointerMove(t.clientX, t.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      recordPointerMove(t.clientX, t.clientY);
    };

    const onTouchEnd = () => {
      pointerInside = false;
      hasPath = false;
      travel = 0;
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseout', onMouseOut);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    let rafId = 0;

    const render = (nowMs: number) => {
      const nowSec = nowMs / 1000;
      const { bare: bareBmp, moss: mossBmp } = bitmapsRef.current;

      // Resting stamp every 50ms while stationary > 50ms inside window
      if (pointerInside && nowMs - lastMoveMs > 50 && nowMs - lastRestStampMs >= 50) {
        stamps.push({ x: px, y: py, strength: 0.25, born: nowSec });
        lastRestStampMs = nowMs;
      }

      const { heroW, heroH, dpr, unit, clipX, clipY, clipW, clipH, imgX, imgY, imgW, imgH } =
        metrics;
      const r = rebuildBrush(240 * unit);

      // Rebuild half-res mask every frame with exponential decay
      maskCtx.clearRect(0, 0, mask.width, mask.height);
      if (stamps.length > 0) {
        stamps = stamps.filter((s) => {
          const a = s.strength * Math.exp(-(nowSec - s.born) / 1.1);
          if (a < 0.004) return false;
          maskCtx.globalAlpha = a;
          maskCtx.drawImage(brush, s.x * 0.5 - r, s.y * 0.5 - r);
          return true;
        });
        maskCtx.globalAlpha = 1;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (bareBmp && mossBmp) {
        const zoom = Math.max(0.5, motionRef.current.zoom);
        const pixel = Math.max(0, motionRef.current.pixel);

        const cx = imgX + imgW * 0.5;
        const cy = imgY + imgH * 0.5;
        const w = imgW * zoom;
        const h = imgH * zoom;
        const x0 = cx - w * 0.5;
        const y0 = cy - h * 0.5;

        // Compose masked moss into layer
        layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        layerCtx.clearRect(0, 0, heroW, heroH);
        layerCtx.globalCompositeOperation = 'source-over';
        layerCtx.drawImage(mossBmp, x0, y0, w, h);
        layerCtx.globalCompositeOperation = 'destination-in';
        layerCtx.drawImage(mask, 0, 0, heroW, heroH);
        layerCtx.globalCompositeOperation = 'source-over';

        const drawComposedInto = (targetCtx: CanvasRenderingContext2D) => {
          targetCtx.setTransform(1, 0, 0, 1, 0, 0);
          targetCtx.clearRect(0, 0, targetCtx.canvas.width, targetCtx.canvas.height);
          targetCtx.save();
          targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          targetCtx.beginPath();
          targetCtx.rect(clipX, clipY, clipW, clipH);
          targetCtx.clip();
          targetCtx.drawImage(bareBmp, x0, y0, w, h);
          targetCtx.setTransform(1, 0, 0, 1, 0, 0);
          targetCtx.drawImage(layer, 0, 0);
          targetCtx.restore();
        };

        if (pixel > 0.01) {
          drawComposedInto(sceneCtx);

          const scale = 1 / Math.pow(2, pixel);
          const pw = Math.max(1, Math.round(heroW * scale));
          const ph = Math.max(1, Math.round(heroH * scale));
          if (pixelBuf.width !== pw || pixelBuf.height !== ph) {
            pixelBuf.width = pw;
            pixelBuf.height = ph;
          }

          pixelBufCtx.setTransform(1, 0, 0, 1, 0, 0);
          pixelBufCtx.clearRect(0, 0, pw, ph);
          pixelBufCtx.imageSmoothingEnabled = true;
          pixelBufCtx.drawImage(scene, 0, 0, scene.width, scene.height, 0, 0, pw, ph);

          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.beginPath();
          ctx.rect(clipX, clipY, clipW, clipH);
          ctx.clip();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(pixelBuf, 0, 0, pw, ph, 0, 0, heroW, heroH);
          ctx.restore();
        } else {
          drawComposedInto(ctx);
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseout', onMouseOut);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [heroRef, motionRef]);

  return (
    <>
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      <div ref={clipProbeRef} className={styles.clipProbe} aria-hidden="true">
        <div ref={imageProbeRef} className={styles.imageProbe} />
      </div>
      <div ref={unitProbeRef} className={styles.unitProbe} aria-hidden="true" />
    </>
  );
};
