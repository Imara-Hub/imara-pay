/** "Prices updated today at 14:05" (Bujumbura time). Server component. */
import { getLocale, getTranslations } from 'next-intl/server';

const TZ = 'Africa/Bujumbura';

export async function PricesUpdated({ iso }: { iso: string }) {
  const t = await getTranslations('servicesPage');
  const locale = await getLocale();
  const date = new Date(iso);
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD in Bujumbura
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(date);

  if (day(date) === day(new Date())) return <span>{t('updatedToday', { time })}</span>;
  const d = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: TZ }).format(date);
  return <span>{t('updatedOn', { date: d, time })}</span>;
}
