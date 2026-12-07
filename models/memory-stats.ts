/** 根据出行和地点记录生成回忆页统计。 */
import { getOutings } from './outings';
import { isDateDay } from './dates';
import { tokyoDay } from './checkins';

export function getMemoryStats(data: Record<string, any>, today = tokyoDay()) {
  const outings = getOutings(data),
    days = new Set<string>(),
    photos = new Set<string>(),
    visited = new Set<string>();
  const addPhotos = (ids: unknown) => {
    if (Array.isArray(ids))
      for (const id of ids) if (typeof id === 'string' && id) photos.add(id);
  };
  for (const outing of outings) {
    const end =
      isDateDay(outing.endDay) && outing.endDay >= outing.day
        ? outing.endDay
        : outing.day;
    for (
      let time = Date.parse(outing.day + 'T00:00:00Z'), n = 0;
      time <= Date.parse(end + 'T00:00:00Z') && n <= 366;
      time += 86400000, n++
    ) {
      const day = new Date(time).toISOString().slice(0, 10);
      if (day <= today) days.add(day);
    }
    if (outing.day > today) continue;
    for (const id of outing.placeIds?.length
      ? outing.placeIds
      : outing.placeId
        ? [outing.placeId]
        : [])
      visited.add(id);
    addPhotos(outing.photoIds);
    Object.values(outing.placePhotos || {}).forEach(addPhotos);
  }
  const places = Object.entries(data)
    .filter(([key, value]) => key.startsWith('place:') && value?.id)
    .map(([, value]) => value);
  for (const place of places) {
    if (place.visited) visited.add(place.id);
    if (visited.has(place.id)) addPhotos(place.photoIds);
  }
  for (const [key, value] of Object.entries(data))
    if (key.startsWith('photo:') && value) photos.add(key.slice(6));
  const cities = new Set<string>();
  const explored = Array.from(visited).map((id) => {
    const p = places.find((p) => p.id === id),
      automatic = data['place-city:' + id];
    const manual =
      typeof p?.city === 'string' ? p.city.trim().normalize('NFKC') : '';
    const city = manual || automatic?.city || '';
    const matching = manual
      ? Object.values(data).find(
          (v: any) => v?.status === 'matched' && v?.city === manual,
        )
      : automatic;
    if (city) cities.add(matching?.cityKey || city);
    return {
      id,
      name:
        p?.name ||
        outings.find((o) => o.placeId === id || o.placeIds?.includes(id))
          ?.place ||
        '已打卡地点',
      city,
      editable: !!p,
      cityStatus: automatic?.status || 'pending',
    };
  });
  return {
    days: days.size,
    cities: cities.size,
    places: visited.size,
    photos: photos.size,
    explored,
    missingCities: explored.filter((p) => !p.city).length,
  };
}
