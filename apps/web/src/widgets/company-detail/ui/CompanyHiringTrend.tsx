import type { ReactNode } from 'react';
import {
  MIN_JOBS_FOR_STATS,
  type CompanyJobStats,
  type Share,
} from '@/entities/company/model/jobStats';

const STACK_COLORS = ['bg-blue-500', 'bg-blue-200', 'bg-gray-500', 'bg-gray-300', 'bg-gray-200'];
const RANK_COUNT = 6;

const percent = (value: number) => `${Math.round(value)}%`;

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-gray-200 p-5 ${className}`}>{children}</div>;
}

function Kpi({
  label,
  value,
  note,
  pct,
}: {
  label: string;
  value: string;
  note: string;
  pct: number;
}) {
  return (
    <Card>
      <p className="text-sm font-semibold text-gray-900">{label}</p>
      <p className="mt-2 text-xl font-bold text-gray-900 md:text-2xl">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{note}</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100">
        <span className="block h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
      </div>
    </Card>
  );
}

/** 100% 누적 막대 한 줄과 범례. 색이 모자라는 뒤쪽 항목은 `기타` 로 묶는다. */
function Stacked({ title, items }: { title: string; items: Share[] }) {
  if (items.length === 0) {
    return null;
  }
  const head = items.slice(0, STACK_COLORS.length - 1);
  const rest = items.slice(STACK_COLORS.length - 1);
  const shown =
    rest.length > 1
      ? [
          ...head,
          {
            code: 'ETC',
            label: '기타',
            count: 0,
            pct: rest.reduce((sum, item) => sum + item.pct, 0),
          },
        ]
      : items;
  return (
    <Card>
      <p className="text-base font-semibold text-gray-900">{title}</p>
      <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-gray-100">
        {shown.map((item, index) => (
          <span key={item.code} className={STACK_COLORS[index]} style={{ width: `${item.pct}%` }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        {shown.map((item, index) => (
          <li key={item.code} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${STACK_COLORS[index]}`} />
            {item.label} {percent(item.pct)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** 많은 순으로 여섯 줄. 막대 길이는 전체에 대한 비율이다. */
function Rank({ title, items }: { title: string; items: Share[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <Card>
      <p className="text-base font-semibold text-gray-900">{title}</p>
      <ul className="mt-4 flex flex-col gap-3 text-xs">
        {items.slice(0, RANK_COUNT).map((item) => (
          <li
            key={item.code}
            className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)_2.5rem] items-center gap-3"
          >
            <span className="truncate text-gray-700">{item.label}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-gray-100">
              <span
                className="block h-full rounded-full bg-blue-500"
                style={{ width: `${item.pct}%` }}
              />
            </span>
            <span className="text-right font-semibold text-gray-900">{percent(item.pct)}</span>
          </li>
        ))}
      </ul>
      {items.length > RANK_COUNT ? (
        <p className="mt-3 text-xs text-gray-400">그 밖에 {items.length - RANK_COUNT}개</p>
      ) : null}
    </Card>
  );
}

function Monthly({ data }: { data: CompanyJobStats['monthly'] }) {
  const max = Math.max(1, ...data.map((item) => item.total));
  return (
    <Card>
      <div className="flex items-center justify-between">
        <p className="text-base font-semibold text-gray-900">월별 공고 등록</p>
        <span className="text-xs text-gray-400">최근 12개월</span>
      </div>
      <div className="mt-8 flex h-32 items-end gap-1 border-b border-gray-200 md:gap-3">
        {data.map((item) => (
          <div key={item.month} className="relative flex h-full flex-1 items-end justify-center">
            {item.total > 0 ? (
              <>
                <span
                  className="absolute inset-x-0 pb-1 text-center text-[10px] text-gray-500 md:text-xs"
                  style={{ bottom: `${(item.total / max) * 100}%` }}
                >
                  {item.total}
                </span>
                <span
                  className="relative w-full max-w-5 rounded-t-xs bg-blue-200"
                  style={{ height: `${(item.total / max) * 100}%` }}
                >
                  {item.intern > 0 ? (
                    <span
                      className="absolute inset-x-0 bottom-0 rounded-t-xs bg-blue-500"
                      style={{ height: `${(item.intern / item.total) * 100}%` }}
                    />
                  ) : null}
                </span>
              </>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1 text-[10px] text-gray-400 md:gap-3 md:text-xs">
        {data.map((item) => (
          <span key={item.month} className="flex-1 text-center">
            {Number(item.month.slice(5))}월
          </span>
        ))}
      </div>
      <ul className="mt-3 flex gap-4 text-xs text-gray-500">
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-blue-200" />
          전체 공고
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-blue-500" />
          인턴
        </li>
      </ul>
    </Card>
  );
}

/**
 * 시안의 `채용 경향`. 오공고에 등록된 이 회사 공고(모집 중 + 마감)를 집계한 것이다(`buildCompanyJobStats`).
 * 공고가 다섯 건 미만이면 시안 `정보 부족.png` 처럼 통계 대신 안내만 둔다.
 */
export function CompanyHiringTrend({ stats }: { stats: CompanyJobStats }) {
  if (stats.total < MIN_JOBS_FOR_STATS) {
    return (
      <div className="rounded-xl bg-gray-50 px-5 py-10 text-center">
        <p className="text-sm font-semibold text-gray-900">아직 채용 경향을 분석하기 어려워요.</p>
        <p className="mt-2 text-sm text-gray-500">
          등록된 공고가 {MIN_JOBS_FOR_STATS}건 미만인 경우 통계를 제공하지 않아요.
        </p>
      </div>
    );
  }
  const topField = stats.field[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {topField ? (
          <Kpi
            label="가장 많이 채용한 직군"
            value={topField.label}
            note={`전체 공고의 ${percent(topField.pct)}`}
            pct={topField.pct}
          />
        ) : null}
        <Kpi
          label="상시 채용 비율"
          value={percent(stats.alwaysOpenPct)}
          note={
            stats.avgPeriodDays === undefined
              ? '마감일이 없는 공고의 비율'
              : `기간 채용 평균 ${Math.round(stats.avgPeriodDays)}일`
          }
          pct={stats.alwaysOpenPct}
        />
        <Stacked title="고용 형태" items={stats.employment} />
        <Stacked title="경력 구분" items={stats.experience} />
        <Rank title="직군별 채용" items={stats.field} />
        <Rank title="직무별 채용" items={stats.role} />
      </div>
      <Monthly data={stats.monthly} />
      <p className="text-xs text-gray-400">
        모집 중·마감 공고 합산 · 오공고 등록 공고의 특성이며 실제 채용 인원 비율과 다를 수 있어요.
      </p>
    </div>
  );
}
