import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { loadLogBitmaps } from '../../lib/loadImages';
import { HeroNav, type HeroNavigationTarget } from './HeroNav';
import { LogCanvas, type HeroMotionValues } from './LogCanvas';
import styles from './Hero.module.css';

interface HeroProps {
  onEnterPlatform: (target?: HeroNavigationTarget) => void;
  replayKey?: number;
  onReplayIntro: () => void;
}

const LINE_1 = 'Every field';
const LINE_2 = 'tells a yield.';

export const Hero: React.FC<HeroProps> = ({
  onEnterPlatform,
  replayKey = 0,
  onReplayIntro,
}) => {
  const heroRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const line1Ref = useRef<HTMLSpanElement>(null);
  const line2Ref = useRef<HTMLSpanElement>(null);
  const leadRef = useRef<HTMLParagraphElement>(null);
  const actionCopyRef = useRef<HTMLParagraphElement>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLParagraphElement>(null);

  const motionRef = useRef<HeroMotionValues>({ zoom: 2.6, pixel: 6 });
  const enteredRef = useRef(false);

  const [bitmaps, setBitmaps] = useState<{
    bare: ImageBitmap | null;
    moss: ImageBitmap | null;
  }>({ bare: null, moss: null });

  const [displayCounter, setDisplayCounter] = useState('00');

  // Smooth scroll / swipe down gesture to enter Platform
  useEffect(() => {
    enteredRef.current = false;
    let touchStartY: number | null = null;

    const triggerEnter = () => {
      if (enteredRef.current) return;
      enteredRef.current = true;
      onEnterPlatform({ workspace: 'executive' });
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 30) {
        triggerEnter();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) touchStartY = t.clientY;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartY === null) return;
      const t = e.changedTouches[0];
      if (t && touchStartY - t.clientY > 48) {
        triggerEnter();
      }
      touchStartY = null;
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [onEnterPlatform]);

  // M1 Preloader & M2 Reveal Sequence (StrictMode safe)
  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();

    // Reset motion & display counter for fresh / replayed intro
    motionRef.current.zoom = 2.6;
    motionRef.current.pixel = 6;
    setDisplayCounter('00');

    const counterProxy = { value: 0 };
    const syncCounter = () => {
      const n = Math.min(100, Math.max(0, Math.round(counterProxy.value)));
      setDisplayCounter(String(n).padStart(2, '0'));
    };

    const rootEl = heroRef.current;
    let ctx: gsap.Context | null = null;
    let quickProgress: gsap.QuickToFunc | null = null;

    if (rootEl) {
      ctx = gsap.context(() => {
        if (counterRef.current) {
          gsap.set(counterRef.current, { opacity: 1 });
        }
        quickProgress = gsap.quickTo(counterProxy, 'value', {
          duration: 0.4,
          ease: 'power1.out',
          onUpdate: syncCounter,
        });
      }, rootEl);
    }

    const run = async () => {
      const fontsPromise =
        typeof document !== 'undefined' && 'fonts' in document
          ? Promise.allSettled([
              document.fonts.load('italic 400 1em "Instrument Serif"'),
              document.fonts.load('400 1em "Instrument Sans"'),
              document.fonts.load('500 1em "Instrument Sans"'),
            ])
          : Promise.resolve([]);

      const imagesPromise = loadLogBitmaps((p) => {
        if (cancelled) return;
        quickProgress?.(p * 90);
      }, abortController.signal);

      const [loaded] = await Promise.all([imagesPromise, fontsPromise]);

      if (cancelled) {
        loaded.bare?.close();
        loaded.moss?.close();
        return;
      }

      if (!loaded.failed) {
        setBitmaps({ bare: loaded.bare, moss: loaded.moss });
      } else {
        loaded.bare?.close();
        loaded.moss?.close();
        setBitmaps({ bare: null, moss: null });
      }

      if (!rootEl) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        motionRef.current.zoom = 1;
        motionRef.current.pixel = 0;
        setDisplayCounter('100');
        ctx?.add(() => {
          [
            counterRef.current,
          ].forEach((el) => el && gsap.set(el, { opacity: 0 }));
          [
            navRef.current,
            leadRef.current,
            actionCopyRef.current,
            ctaRef.current,
            bottomBarRef.current,
          ].forEach((el) => el && gsap.set(el, { opacity: 1, filter: 'none', clearProps: 'transform' }));
          const allChars = rootEl.querySelectorAll(`.${styles.char}`);
          if (allChars.length > 0) {
            gsap.set(allChars, { opacity: 1, filter: 'none', xPercent: 0 });
          }
        });
        return;
      }

      // Start t = 0 M1 finish + M2 reveal inside gsap.context (never return a function inside callback)
      ctx?.add(() => {
        const tl = gsap.timeline();

        // M1: counter -> 100 (0 -> 0.8s)
        tl.to(
          counterProxy,
          {
            value: 100,
            duration: 0.8,
            ease: 'power1.out',
            onUpdate: syncCounter,
          },
          0
        );

        // M1: zoom 2.6 -> 1 (0 -> 0.9s, expo.out)
        tl.to(
          motionRef.current,
          {
            zoom: 1,
            duration: 0.9,
            ease: 'expo.out',
          },
          0
        );

        // M1: pixel log2(blockSize) 6 -> 0 (0 -> 1.0s, linear)
        tl.to(
          motionRef.current,
          {
            pixel: 0,
            duration: 1.0,
            ease: 'none',
          },
          0
        );

        // M1: counter fades 1 -> 0 (0.85 -> 1.25s)
        if (counterRef.current) {
          tl.to(
            counterRef.current,
            {
              opacity: 0,
              duration: 0.4,
              ease: 'power1.in',
            },
            0.85
          );
        }

        // M2: t = 1.0s Nav
        if (navRef.current) {
          tl.fromTo(
            navRef.current,
            { opacity: 0, filter: 'blur(8px)' },
            {
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.5,
              ease: 'power2.out',
              clearProps: 'filter',
            },
            1.0
          );
        }

        // M2: t = 1.3s Both headline lines simultaneously
        const line1Chars = line1Ref.current?.querySelectorAll(`.${styles.char}`);
        const line2Chars = line2Ref.current?.querySelectorAll(`.${styles.char}`);
        if (line1Chars && line1Chars.length > 0) {
          tl.fromTo(
            line1Chars,
            { opacity: 0, filter: 'blur(18px)', xPercent: -30 },
            {
              opacity: 1,
              filter: 'blur(0px)',
              xPercent: 0,
              duration: 0.8,
              ease: 'power2.out',
              stagger: 0.035,
              clearProps: 'filter,transform',
            },
            1.3
          );
        }
        if (line2Chars && line2Chars.length > 0) {
          tl.fromTo(
            line2Chars,
            { opacity: 0, filter: 'blur(18px)', xPercent: -30 },
            {
              opacity: 1,
              filter: 'blur(0px)',
              xPercent: 0,
              duration: 0.8,
              ease: 'power2.out',
              stagger: 0.035,
              clearProps: 'filter,transform',
            },
            1.3
          );
        }

        // M2: t = 2.1s Lead
        if (leadRef.current) {
          tl.fromTo(
            leadRef.current,
            { opacity: 0, filter: 'blur(10px)' },
            {
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.6,
              ease: 'power2.out',
              clearProps: 'filter',
            },
            2.1
          );
        }

        // M2: t = 2.5s Bottom bar
        if (bottomBarRef.current) {
          tl.fromTo(
            bottomBarRef.current,
            { opacity: 0, filter: 'blur(10px)' },
            {
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.6,
              ease: 'power2.out',
              clearProps: 'filter',
            },
            2.5
          );
        }

        // M2: t = 2.7s Action paragraph
        if (actionCopyRef.current) {
          tl.fromTo(
            actionCopyRef.current,
            { opacity: 0, filter: 'blur(10px)' },
            {
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.6,
              ease: 'power2.out',
              clearProps: 'filter',
            },
            2.7
          );
        }

        // M2: t = 2.85s CTA
        if (ctaRef.current) {
          tl.fromTo(
            ctaRef.current,
            { opacity: 0, filter: 'blur(10px)' },
            {
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.6,
              ease: 'power2.out',
              clearProps: 'filter',
            },
            2.85
          );
        }
      });
    };

    void run();

    return () => {
      cancelled = true;
      abortController.abort();
      ctx?.revert();
    };
  }, [replayKey]);

  // Clean up decoded bitmaps on unmount
  useEffect(() => {
    return () => {
      bitmaps.bare?.close();
      bitmaps.moss?.close();
    };
  }, [bitmaps]);

  return (
    <main ref={heroRef} className={styles.hero}>
      <LogCanvas
        bare={bitmaps.bare}
        moss={bitmaps.moss}
        motionRef={motionRef}
        heroRef={heroRef}
      />

      <HeroNav
        navRef={navRef}
        onNavigate={(target) => onEnterPlatform(target)}
        onReplayIntro={onReplayIntro}
      />

      <div className={styles.headlineGroup}>
        <h1 className={styles.headline} aria-label="Every field tells a yield.">
          <span ref={line1Ref} className={styles.displaySerif} aria-hidden="true">
            {Array.from(LINE_1).map((ch, idx) => (
              <span key={`l1-${idx}`} className={styles.char}>
                {ch}
              </span>
            ))}
          </span>
          <span ref={line2Ref} className={styles.displaySans} aria-hidden="true">
            {Array.from(LINE_2).map((ch, idx) => (
              <span key={`l2-${idx}`} className={styles.char}>
                {ch}
              </span>
            ))}
          </span>
        </h1>

        <p ref={leadRef} className={styles.lead}>
          Turn raw QA/QC field logs, soil lab diagnostics, and block telemetry into structured
          harvest decisions.
        </p>
      </div>

      <section className={styles.actionBlock} aria-label="Platform overview">
        <p ref={actionCopyRef} className={styles.actionCopy}>
          REDSKY 86 transforms chili agronomy data into ML yield projections and real-time cashflow
          models — without losing the story behind every block.
        </p>
        <button
          ref={ctaRef}
          type="button"
          onClick={() => onEnterPlatform({ workspace: 'executive' })}
          className={styles.ctaButton}
        >
          Enter Command
        </button>
      </section>

      <div ref={bottomBarRef} className={styles.bottomBar}>
        <button
          type="button"
          onClick={() => onEnterPlatform({ workspace: 'executive' })}
          className={styles.scrollPrompt}
        >
          <span className={styles.arrowCircle} aria-hidden="true">
            ↓
          </span>
          <span className={styles.smallText}>Scroll down for platform</span>
        </button>
        <span className={styles.smallText}>RS–86</span>
      </div>

      <p ref={counterRef} className={styles.counter} aria-live="polite">
        {displayCounter}
        <span className={styles.counterPct}>%</span>
      </p>
    </main>
  );
};
