import type { UserCompanyHeadcountMonthResponse } from '@ogonggo/api';

const TICK_COUNT = 4;

/**
 * 국민연금 가입자 수의 월별 꺾은선. 선과 면은 SVG 로, 축 글자는 HTML 로 그린다 — SVG 를 폭에 맞춰 늘리면
 * (`preserveAspectRatio="none"`) 그 안의 글자도 같이 찌그러진다. 두 달 미만이면 선이 없어 그리지 않는다.
 */
export function HeadcountChart({ items }: { items: UserCompanyHeadcountMonthResponse[] }) {
  if (items.length < 2) {
    return null;
  }
  const values = items.map((item) => item.members);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * 0.15, 1);
  const low = Math.max(0, min - pad);
  const high = max + pad;
  const yOf = (value: number) => (1 - (value - low) / (high - low)) * 100;
  const xOf = (index: number) => (index / (items.length - 1)) * 100;
  const points = items.map((item, index) => `${xOf(index)},${yOf(item.members)}`).join(' ');
  const ticks = Array.from({ length: TICK_COUNT }, (_, index) =>
    Math.round(high - ((high - low) * index) / (TICK_COUNT - 1)),
  );
  const last = items.length - 1;

  return (
    <div
      role="img"
      aria-label={`직원 수 추이. ${items[0]!.month} ${values[0]!.toLocaleString('ko-KR')}명에서 ${items[last]!.month} ${values[last]!.toLocaleString('ko-KR')}명`}
      className="flex gap-3"
    >
      <div className="flex h-40 w-10 shrink-0 flex-col justify-between text-right text-xs text-gray-400">
        {ticks.map((tick, index) => (
          <span key={index} className="flex h-0 items-center justify-end">
            {tick.toLocaleString('ko-KR')}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1 pr-3">
        <div className="relative h-40">
          <div className="absolute inset-0 flex flex-col justify-between">
            {ticks.map((_, index) => (
              <span key={index} className="h-px bg-gray-100" />
            ))}
          </div>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <polygon points={`0,100 ${points} 100,100`} className="fill-blue-50" />
            <polyline
              points={points}
              fill="none"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              className="stroke-blue-500"
            />
          </svg>
          <span
            className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500"
            style={{ left: '100%', top: `${yOf(values[last]!)}%` }}
          />
        </div>
        <div className="mt-3 flex justify-between text-[10px] text-gray-400 md:text-xs">
          {items.map((item) => (
            <span key={item.month} className="flex w-0 justify-center whitespace-nowrap">
              {Number(item.month.slice(5))}월
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
