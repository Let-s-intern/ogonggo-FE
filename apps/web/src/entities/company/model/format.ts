const EOK = 100_000_000;
const JO = 10_000 * EOK;

function withCommas(value: number): string {
  return value.toLocaleString('ko-KR');
}

/** 원 단위 금액을 `2조 6,983억원`·`3,360억원`·`1억 1,400만원` 처럼 두 단위까지 적는다. 음수는 앞에 `-` 를 붙인다. */
export function formatWon(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= JO) {
    const jo = Math.floor(abs / JO);
    const eok = Math.round((abs % JO) / EOK);
    return `${sign}${withCommas(jo)}조${eok > 0 ? ` ${withCommas(eok)}억` : ''}원`;
  }
  if (abs >= 100 * EOK) {
    return `${sign}${withCommas(Math.round(abs / EOK))}억원`;
  }
  if (abs >= EOK) {
    const eok = Math.floor(abs / EOK);
    const man = Math.round((abs % EOK) / 10_000);
    return `${sign}${withCommas(eok)}억${man > 0 ? ` ${withCommas(man)}만` : ''}원`;
  }
  return `${sign}${withCommas(Math.round(abs / 10_000))}만원`;
}

/** 요약 칸에 쓰는 짧은 표기. 조 단위는 소수 한 자리(`2.7조원`)이고 그 아래는 `formatWon` 과 같다. */
export function formatWonShort(value: number): string {
  if (Math.abs(value) >= JO) {
    return `${(value / JO).toFixed(1)}조원`;
  }
  return formatWon(value);
}

/** 원 단위 금액을 억원 숫자로. 재무 차트의 막대 값과 축에 쓴다. */
export function toEok(value: number): number {
  return Math.round(value / EOK);
}

/** `2026-10` → `2026.10` */
export function formatYearMonth(value: string): string {
  return value.replace('-', '.');
}

export const COMPANY_SIZE_LABEL: Record<string, string> = {
  LARGE: '대기업',
  MID_SIZED: '중견기업',
  STARTUP: '스타트업',
  SMALL: '중소기업',
};

/** 기업관 숫자의 출처 표기. 기업관 상세 아래와 공고 상세의 `기업 정보` 탭이 같은 문구를 쓴다. */
export const COMPANY_DATA_SOURCE_NOTE =
  '정보 출처: 금융위원회 기업기본정보·기업재무정보, 국민연금공단';
