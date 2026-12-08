/**
 * Admin alerts on Telegram. Optional: does nothing until TELEGRAM_BOT_TOKEN and
 * TELEGRAM_ADMIN_CHAT_ID are set. Never throws: an alert failing must not break a request.
 */
import { env } from '../env';

export async function alertAdmin(text: string): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_CHAT_ID) {
    console.warn('[alert]', text);
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_ADMIN_CHAT_ID, text: `Imara Pay: ${text}` }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error('[alert] Telegram HTTP', res.status);
  } catch (err) {
    console.error('[alert] Telegram failed:', (err as Error).message);
  }
}
