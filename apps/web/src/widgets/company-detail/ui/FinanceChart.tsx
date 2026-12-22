import type { UserCompanyFinanceResponse } from '@ogonggo/api';
import { toEok } from '@/entities/company/model/format';

/**
 * 연도별 매출과 영업이익 막대. 영업손실은 0 선 아래로 내려가는 붉은 막대다. 값은 억원으로 바꿔 그린다.
 * 막대 높이는 `가장 큰 값 - 가장 작은 값(0 이하)` 구간에 대한 비율이고, 0 선의 자리도 같은 구간에서 정한다.
 */
export function FinanceChart({ items }: { items: UserCompanyFinanceResponse[] }) {
  const rows = items.map((item) => ({
    year: item.year,
    sales: item.sales === undefined ? undefined : toEok(item.sales),
    profit: item.operatingProfit === undefined ? undefined : toEok(item.operatingProfit),
  }));
  const all = rows.flatMap((row) => [row.sales ?? 0, row.profit ?? 0]);
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  const span = max - min || 1;
  const zeroTop = (max / span) * 100;
  const hasLoss = rows.some((row) => (row.profit ?? 0) < 0);

  const bar = (value: number | undefined, className: string) => {
    if (value === undefined || value === 0) {
      return <span className="w-3 md:w-4" />;
    }
    const height = (Math.abs(value) / span) * 100;
    return (
      <span className="relative h-full w-3 md:w-4">
        <span
          className={`absolute inset-x-0 ${value > 0 ? 'rounded-t-xs' : 'rounded-b-xs'} ${className}`}
          style={
            value > 0
              ? { bottom: `${100 - zeroTop}%`, height: `${height}%` }
              : { top: `${zeroTop}%`, height: `${height}%` }
          }
        />
      </span>
    );
  };

  return (
    <div>
      <ul className="mb-4 flex gap-4 text-xs text-gray-500">
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-blue-500" />
          매출
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-blue-200" />
          영업이익
        </li>
        {hasLoss ? (
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-red-400" />
            영업손실
          </li>
        ) : null}
      </ul>
      <div className="flex gap-3">
        <div className="relative h-44 w-12 shrink-0 text-right text-xs text-gray-400">
          <span className="absolute top-0 right-0 flex h-0 items-center">
            {max.toLocaleString('ko-KR')}
          </span>
          <span className="absolute right-0 flex h-0 items-center" style={{ top: `${zeroTop}%` }}>
            0
          </span>
          {min < 0 ? (
            <span className="absolute right-0 bottom-0 flex h-0 items-center">
              {min.toLocaleString('ko-KR')}
            </span>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-44">
            <span className="absolute inset-x-0 top-0 h-px bg-gray-100" />
            <span className="absolute inset-x-0 h-px bg-gray-300" style={{ top: `${zeroTop}%` }} />
            {rows.map((row) => (
              <div key={row.year} className="relative flex flex-1 justify-center gap-1">
                {row.sales !== undefined && row.sales > 0 ? (
                  <span
                    className="absolute inset-x-0 pb-1 text-center text-[10px] text-gray-500 md:text-xs"
                    style={{ bottom: `${100 - zeroTop + (row.sales / span) * 100}%` }}
                  >
                    {row.sales.toLocaleString('ko-KR')}
                  </span>
                ) : null}
                {bar(row.sales, 'bg-blue-500')}
                {bar(row.profit, (row.profit ?? 0) < 0 ? 'bg-red-400' : 'bg-blue-200')}
              </div>
            ))}
          </div>
          <div className="mt-3 flex text-xs text-gray-400">
            {rows.map((row) => (
              <span key={row.year} className="flex-1 text-center">
                {row.year}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>연도별 매출과 영업이익(억원)</caption>
        <thead>
          <tr>
            <th>연도</th>
            <th>매출</th>
            <th>영업이익</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.year}>
              <td>{row.year}</td>
              <td>{row.sales ?? '없음'}</td>
              <td>{row.profit ?? '없음'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
