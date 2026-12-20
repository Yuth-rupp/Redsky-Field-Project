import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { WorkspaceId } from '../../data/farmTypes';
import { useTruth } from '../../lib/useTruth';
import styles from './HeroNav.module.css';

export interface HeroNavigationTarget {
  workspace: WorkspaceId;
  subTab?: string;
  openBrief?: boolean;
  openTeacherGuide?: boolean;
}

interface HeroNavProps {
  navRef: React.RefObject<HTMLElement | null>;
  onNavigate: (target: HeroNavigationTarget) => void;
  onReplayIntro: () => void;
}

export const HeroNav: React.FC<HeroNavProps> = ({ navRef, onNavigate, onReplayIntro }) => {
  const { truth } = useTruth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  const navLinks = useMemo<{ label: string; hint: string; target: HeroNavigationTarget }[]>(
    () => [
      { label: 'Command', hint: 'Overview', target: { workspace: 'executive' } },
      { label: 'Blocks', hint: `${truth.farm.mapped_blocks} Blocks`, target: { workspace: 'blocks', subTab: 'explorer' } },
      { label: 'ML Yield', hint: '3-Model Sim', target: { workspace: 'ml', subTab: 'simulator' } },
      { label: 'Cashflow', hint: 'P10–P90', target: { workspace: 'cashflow', subTab: 'simulator' } },
      { label: 'Pipeline', hint: 'QA/QC ETL', target: { workspace: 'data', subTab: 'pipeline' } },
      { label: 'Map', hint: 'Spatial & Weather', target: { workspace: 'executive', subTab: 'spatial' } },
      { label: 'Brief', hint: 'Print PDF', target: { workspace: 'executive', openBrief: true } },
    ],
    [truth.farm.mapped_blocks]
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleLinkClick = (target: HeroNavigationTarget) => {
    setMenuOpen(false);
    onNavigate(target);
  };

  return (
    <header ref={navRef} className={styles.nav}>
      <button
        type="button"
        onClick={onReplayIntro}
        className={styles.wordmarkBtn}
        aria-label="redsky86 — Replay intro"
      >
        <svg
          className={styles.wordmarkSvg}
          viewBox="0 0 106 30"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <text
            x="0"
            y="22.5"
            fill="currentColor"
            fontFamily="Instrument Sans, sans-serif"
            fontSize="21.5"
            fontWeight="600"
            letterSpacing="-0.95"
          >
            redsky
          </text>
          <text
            x="66"
            y="22.5"
            fill="currentColor"
            fontFamily="Instrument Serif, Georgia, serif"
            fontStyle="italic"
            fontSize="24"
            fontWeight="400"
            letterSpacing="-0.5"
          >
            86
          </text>
          <circle cx="96.5" cy="9.5" r="2.4" fill="#D0F24B" />
        </svg>
      </button>

      <nav className={styles.pill} aria-label="Platform shortcuts">
        {navLinks.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => handleLinkClick(item.target)}
            className={styles.navLink}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div ref={menuWrapRef} className={styles.menuWrap}>
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className={styles.menuButton}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
        >
          menu
        </button>

        {menuOpen && (
          <div className={styles.menuPopover} role="menu">
            {navLinks.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => handleLinkClick(item.target)}
                className={styles.menuPopoverItem}
              >
                <span>{item.label}</span>
                <span className={styles.menuPopoverSub}>{item.hint}</span>
              </button>
            ))}
            <div className={styles.menuDivider} />
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                handleLinkClick({ workspace: 'executive', openTeacherGuide: true })
              }
              className={`${styles.menuPopoverItem} ${styles.menuPopoverAccent}`}
            >
              <span>Teacher Review Guide</span>
              <span className={styles.menuPopoverSub}>5 Steps</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
