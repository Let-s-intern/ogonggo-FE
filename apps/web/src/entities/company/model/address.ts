export type AddressPrecision = 'building' | 'road' | 'district';

/**
 * 공공데이터 주소에는 층·호수·건물명·괄호 동 이름이 붙어 있다. 지도에서 찾을 후보를 도로명 + 건물번호, 도로, 시·군·구
 * 순으로 넓혀 가며 만든다. 기업관 프로토타입(`company-hall-prototype/lib/geocode.ts`)의 규칙이다.
 */
export function addressCandidates(address: string): { q: string; precision: AddressPrecision }[] {
  const full = address.replace(/\s+/g, ' ').trim();
  const out: { q: string; precision: AddressPrecision }[] = [];
  const road = /^(.*?\S+(?:로|길))\s+(\d+(?:-\d+)?)/.exec(full);
  if (road) {
    out.push({ q: `${road[1]} ${road[2]}`, precision: 'building' });
    out.push({ q: road[1]!, precision: 'road' });
  } else {
    out.push({ q: full.split(/[,(]/)[0]!.trim(), precision: 'road' });
  }
  out.push({ q: full.split(' ').slice(0, 3).join(' '), precision: 'district' });
  return out.filter(
    (item, index) => item.q && out.findIndex((other) => other.q === item.q) === index,
  );
}

/** `서울특별시 강남구 테헤란로 142 4층 (역삼동, 아크플레이스)` 를 도로명 주소와 나머지(층, 건물명)로 나눈다. */
export function splitAddress(address: string): { full: string; main: string; detail: string } {
  const full = address.replace(/\s+/g, ' ').trim();
  const [first] = addressCandidates(full);
  const main = first?.precision === 'building' ? first.q : full;
  const detail = full.startsWith(main) ? full.slice(main.length).replace(/^[\s,]+/, '') : '';
  return { full, main, detail };
}
