/** 将不同版本的计划转换成日历可使用的数据。 */
import { getDateDay, isDateDay } from './dates';
export type Plan = {
  id: string;
  placeId?: string;
  placeIds?: string[];
  day: string;
  endDay: string;
  kind: 'date' | 'trip';
  title: string;
  place: string;
  note: string;
  time: string;
  updatedAt?: string;
};
export function getPlans(data: Record<string, any>): Plan[] {
  return Object.entries(data)
    .filter(([id]) => id === 'date' || /^plan:[a-f0-9-]{36}$/.test(id))
    .flatMap(([id, p]) => {
      const day = getDateDay(p);
      if (!day || typeof p?.title !== 'string') return [];
      return [
        {
          id,
          placeId: typeof p.placeId === 'string' ? p.placeId : undefined,
          placeIds: Array.isArray(p.placeIds)
            ? p.placeIds.filter((id: unknown) => typeof id === 'string')
            : typeof p.placeId === 'string'
              ? [p.placeId]
              : undefined,
          day,
          endDay: isDateDay(p.endDay) && p.endDay >= day ? p.endDay : day,
          kind: p.kind === 'trip' ? ('trip' as const) : ('date' as const),
          title: p.title,
          place: typeof p.place === 'string' ? p.place : '',
          note: typeof p.note === 'string' ? p.note : '',
          time: typeof p.time === 'string' ? p.time : '',
          updatedAt: p.updatedAt,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        a.time.localeCompare(b.time) ||
        a.id.localeCompare(b.id),
    );
}
