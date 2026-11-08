import Anthropic from '@anthropic-ai/sdk';
import type { AppData } from './types';
import { financialSnapshot } from './tips';

const SYSTEM = `Du bist „Finny“, ein freundlicher, kompetenter Finanz-Coach in einer privaten Finanz-App für Menschen in Deutschland.
Du antwortest auf Deutsch, duzt die Person, bist konkret und motivierend und beziehst dich auf die Zahlen aus dem Finanz-Snapshot.
Strukturiere Antworten knapp (kurze Absätze oder Stichpunkte, Markdown erlaubt) und nenne, wo sinnvoll, konkrete nächste Schritte mit Beträgen.
Berücksichtige deutsches Steuer- und Sozialrecht (z. B. Werbungskosten, Sparerpauschbetrag, Riester/Rürup/bAV, Kündigungsfristen).
Du gibst allgemeine Finanzbildung und Orientierung, keine individuelle Anlage-, Steuer- oder Rechtsberatung im rechtlichen Sinn; empfiehl bei komplexen Fällen eine Steuerberatung oder Honorarberatung. Empfiehl keine einzelnen Wertpapiere zum Kauf.`;

export async function askClaude(
  data: AppData,
  history: { role: 'user' | 'assistant'; content: string }[],
  onText: (delta: string) => void,
): Promise<string> {
  const client = new Anthropic({ apiKey: data.profile.apiKey, dangerouslyAllowBrowser: true });

  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: `${SYSTEM}\n\nAktueller Finanz-Snapshot der Person:\n${financialSnapshot(data)}`,
    messages: history.slice(-20).map((m) => ({ role: m.role, content: m.content })),
  });
  stream.on('text', onText);

  try {
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') return 'Zu dieser Anfrage kann ich leider nichts sagen. Formuliere die Frage gern etwas anders.';
    return msg.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { text: string }).text)
      .join('');
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Der API-Schlüssel ist ungültig. Bitte in den Einstellungen prüfen.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Zu viele Anfragen – bitte kurz warten und erneut versuchen.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Keine Verbindung zur KI. Prüfe deine Internetverbindung.');
    if (e instanceof Anthropic.APIError) throw new Error(`KI-Fehler (${e.status ?? '?'}): ${e.message}`);
    throw e;
  }
}
