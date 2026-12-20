import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install RedSky 86 for offline field use"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#3085D2]/30 bg-[#EFF6FF] px-3 text-xs font-semibold text-[#256DB0] whitespace-nowrap transition-colors hover:bg-[#3085D2] hover:text-white dark:border-sky-500/35 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-[#3085D2] dark:hover:text-white"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden 2xl:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install RedSky 86 on iPhone or iPad"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Install RedSky 86 on iOS
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
                <br />
                3. Launch RedSky 86 offline at Damnak Troyoeung with IndexedDB persistence enabled.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#3085D2] py-2 text-xs font-semibold text-white hover:bg-[#256DB0]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
