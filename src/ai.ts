import { useEffect, useState } from 'react';
import type { AppData } from './types';
import { financialSnapshot } from './tips';
import { IN_CLAUDE, capability, claudeErrorText, type SampleFn } from './platform';

/** Ist die KI nutzbar? In Claude über das eigene Claude-Konto, sonst mit API-Schlüssel. */
export function useAiAvailable(data: AppData): boolean | null {
  const [ok, setOk] = useState<boolean | null>(IN_CLAUDE ? null : !!data.profile.apiKey);
  useEffect(() => {
    if (!IN_CLAUDE) {
      setOk(!!data.profile.apiKey);
      return;
    }
    let alive = true;
    capability<SampleFn>('sample').then((s) => alive && setOk(!!s));
    return () => {
      alive = false;
    };
  }, [data.profile.apiKey]);
  return ok;
}

export async function askClaude(data: AppData, history: { role: 'user' | 'assistant'; content: string }[], onText: (delta: string) => void): Promise<string> {
  if (!IN_CLAUDE) {
    const { askClaudeSdk } = await import('./aiSdk');
    return askClaudeSdk(data, history, onText);
  }
  const sample = await capability<SampleFn>('sample');
  if (!sample) throw new Error('Die KI ist in dieser Ansicht nicht verfügbar.');
  const { SYSTEM } = await import('./aiPrompt');
  const rules = `${SYSTEM}\n\nAktueller Finanz-Snapshot der Person:\n${financialSnapshot(data)}`;
  try {
    let last = '';
    const res = await sample([{ role: 'user', content: rules }, ...history.slice(-20)], {
      cache: false,
      onText: ({ text }: { text: string }) => {
        onText(text.slice(last.length));
        last = text;
      },
    });
    return res.text;
  } catch (e) {
    throw new Error(claudeErrorText(e));
  }
}
