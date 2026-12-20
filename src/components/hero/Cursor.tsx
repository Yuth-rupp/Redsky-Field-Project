import React, { useEffect, useRef, useState } from 'react';
import styles from './Cursor.module.css';

export const Cursor: React.FC = () => {
  const elRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setEnabled(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const el = elRef.current;
    if (!el) return;

    let targetX = -9999;
    let targetY = -9999;
    let currentX = -9999;
    let currentY = -9999;
    let initialized = false;
    let lastTime = performance.now();
    let rafId = 0;

    const show = () => el.classList.add(styles.visible);
    const hide = () => el.classList.remove(styles.visible);

    const onMouseMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!initialized) {
        currentX = targetX;
        currentY = targetY;
        initialized = true;
      }
      show();
    };

    const onMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        hide();
      }
    };

    const onBlur = () => hide();

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseout', onMouseOut);
    window.addEventListener('blur', onBlur);

    const tick = (now: number) => {
      const dt = Math.min(64, Math.max(0.5, now - lastTime));
      lastTime = now;

      if (initialized) {
        const k = 1 - Math.pow(0.7, dt / 16.67);
        currentX += (targetX - currentX) * k;
        currentY += (targetY - currentY) * k;
        el.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseout', onMouseOut);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled]);

  if (!enabled) return null;

  return <div ref={elRef} className={styles.cursor} aria-hidden="true" />;
};
