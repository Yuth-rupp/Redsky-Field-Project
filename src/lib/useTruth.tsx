import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_TRUTH } from './truthLoader';
import { TruthArtifactSchema, type TruthArtifact } from './truthSchema';

interface TruthContextValue {
  truth: TruthArtifact;
  loading: boolean;
  error: string | null;
  source: 'bundled' | 'runtime_artifact';
}

const TruthContext = createContext<TruthContextValue>({
  truth: INITIAL_TRUTH,
  loading: false,
  error: null,
  source: 'bundled',
});

export function TruthProvider({ children }: { children: React.ReactNode }) {
  const [truth, setTruth] = useState<TruthArtifact>(INITIAL_TRUTH);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<'bundled' | 'runtime_artifact'>('bundled');

  useEffect(() => {
    let active = true;
    const loadArtifact = async () => {
      setLoading(true);
      try {
        const res = await fetch('/artifacts/truth.json', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        const parsed = TruthArtifactSchema.safeParse(json);
        if (!active) return;
        if (parsed.success) {
          setTruth(parsed.data);
          setSource('runtime_artifact');
          setError(null);
        } else {
          setError('Runtime truth artifact failed schema validation; using bundled baseline.');
        }
      } catch {
        // Static / offline environments safely continue using the bundled INITIAL_TRUTH snapshot
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadArtifact();
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<TruthContextValue>(
    () => ({ truth, loading, error, source }),
    [truth, loading, error, source]
  );

  return <TruthContext.Provider value={value}>{children}</TruthContext.Provider>;
}

export function useTruth(): TruthContextValue {
  return useContext(TruthContext);
}
