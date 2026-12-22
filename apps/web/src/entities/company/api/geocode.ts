import { addressCandidates, type AddressPrecision } from '../model/address';

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
/** 좌표는 바뀌지 않으므로 30일 동안 같은 응답을 다시 쓴다. Nominatim 은 초당 1건을 넘기지 말라고 한다. */
const GEOCODE_CACHE_SECONDS = 30 * 24 * 3600;

export interface GeoPoint {
  lat: number;
  lon: number;
  precision: AddressPrecision;
}

async function lookup(q: string): Promise<{ lat: number; lon: number } | null> {
  const url = new URL(NOMINATIM);
  url.search = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'kr',
    'accept-language': 'ko',
  }).toString();
  const response = await fetch(url, {
    headers: { 'User-Agent': 'ogonggo-web (company page map)' },
    signal: AbortSignal.timeout(6000),
    next: { revalidate: GEOCODE_CACHE_SECONDS },
  });
  if (!response.ok) {
    throw new Error(`Nominatim ${response.status}`);
  }
  const [hit] = (await response.json()) as { lat: string; lon: string }[];
  return hit ? { lat: Number(hit.lat), lon: Number(hit.lon) } : null;
}

/**
 * 회사 주소를 좌표로 바꾼다. OpenStreetMap Nominatim(키 없음)을 쓴다 — 기업관 프로토타입에서 카카오 대신 고른 것이다.
 * 건물을 못 찾으면 도로, 시·군·구 순으로 넓혀 찾고 어느 단계에서 찾았는지 함께 돌려준다. 못 찾거나 실패하면 `null` 이다.
 */
export async function geocodeAddress(address: string): Promise<GeoPoint | null> {
  try {
    for (const candidate of addressCandidates(address)) {
      const point = await lookup(candidate.q);
      if (point) {
        return { ...point, precision: candidate.precision };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** OSM 공식 임베드 지도 주소. 마커 하나에 주변 약 500m(시·군·구로만 찾았으면 더 넓게). */
export function osmEmbedUrl(point: GeoPoint): string {
  const span = point.precision === 'district' ? 0.03 : 0.006;
  const bbox = [point.lon - span, point.lat - span * 0.6, point.lon + span, point.lat + span * 0.6]
    .map((value) => value.toFixed(5))
    .join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;
}
