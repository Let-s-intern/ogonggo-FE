import { cn } from '@ogonggo/ui';
import { comparisonRows } from '../model/derive';
import { countedPeriods } from '../model/format';
import type { AdReport } from '../model/types';

/**
 * 01 성과의 비교 표. 머리줄에 공고 전체, 광고 구좌, 공고 전체 대비를 놓고 같은 지표를 같은 식으로 센 값을 세로로 나열한다.
 * 지원 전환율 줄이 KPI 라 배경색으로 강조한다. 값이 없으면 `-` 이고 0 과 구분한다. 숫자는 줄바꿈하지 않고 표가 좁으면
 * 가로로 민다(시안의 규칙).
 */
export function ComparisonTable({ report, banner }: { report: AdReport; banner: boolean }) {
  const rows = comparisonRows(report, banner);
  const periods = countedPeriods(
    report.from,
    report.to,
    report.product.startDate,
    report.product.endDate,
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-2xl border border-gray-200">
        <table
          aria-label="공고 전체와 광고 구좌 성과 비교"
          className="w-full min-w-[640px] border-collapse text-sm tabular-nums"
        >
          <thead>
            <tr className="bg-gray-50 align-bottom text-[13px] font-medium text-gray-600">
              <th scope="col" className="px-4 py-3 text-left font-medium whitespace-nowrap">
                지표
              </th>
              <HeadCell title="공고 전체" sub="모든 경로 합계" period={periods.total} />
              <HeadCell
                title="광고 구좌"
                sub={banner ? '배너로 들어온 것만' : '광고 카드로 들어온 것만'}
                period={periods.slot}
                accent
              />
              <HeadCell title="공고 전체 대비" sub="개수는 비중, 비율은 차이" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className={cn(row.kpi && 'bg-blue-50 font-bold')}>
                <th
                  scope="row"
                  className={cn(
                    'border-t border-gray-200 px-4 py-3.5 text-left text-[15px] whitespace-nowrap',
                    row.kpi ? 'font-bold' : 'font-semibold',
                  )}
                >
                  {row.label}
                  <span className="mt-0.5 block text-xs font-normal text-gray-500">{row.sub}</span>
                </th>
                <td className="border-t border-gray-200 px-4 py-3.5 text-right whitespace-nowrap">
                  {row.total}
                </td>
                <td className="border-t border-gray-200 px-4 py-3.5 text-right font-bold whitespace-nowrap text-blue-700">
                  {row.slot}
                </td>
                <td
                  className={cn(
                    'border-t border-gray-200 px-4 py-3.5 text-right whitespace-nowrap',
                    row.versusHigh ? 'text-blue-700' : 'text-gray-500',
                  )}
                >
                  {row.versus}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ComparisonNotes report={report} banner={banner} />
    </div>
  );
}

function HeadCell({
  title,
  sub,
  period,
  accent,
}: {
  title: string;
  sub: string;
  /** 이 열이 센 기간. */
  period?: string;
  accent?: boolean;
}) {
  return (
    <th
      scope="col"
      className={cn(
        'px-4 py-3 text-right font-medium whitespace-nowrap',
        accent && 'text-blue-700',
      )}
    >
      {title}
      <span className="mt-0.5 block text-xs font-normal text-gray-500">{sub}</span>
      {period ? <span className="block text-xs font-normal text-gray-500">{period}</span> : null}
    </th>
  );
}

/** 표의 값이 비는 까닭. 해당하는 것만 적는다. */
function ComparisonNotes({ report, banner }: { report: AdReport; banner: boolean }) {
  const notes: string[] = [];
  if (banner) {
    notes.push(
      '배너는 공고 밖에서 보이는 광고라 공고 전체 노출에 들어가지 않아요. 그래서 공고 전체 대비는 비워 뒀어요.',
    );
  }
  if (report.targets.length > 1) {
    notes.push(
      '대상 공고가 여럿이라 공고 전체의 도달, 조회한 사람, 평균 빈도는 같은 사람이 겹쳐 합칠 수 없어요.',
    );
  }
  if (report.targets.some((target) => target.total.impressions == null)) {
    notes.push(
      '공고 전체의 노출, 도달, 평균 빈도는 공고 카드 노출을 모으기 시작한 날부터 세요. 그 앞 날짜가 기간에 걸리면 대시로 보여요.',
    );
  }
  if (notes.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {notes.map((note) => (
        <li key={note} className="text-[13px] leading-relaxed break-keep text-gray-500">
          {note}
        </li>
      ))}
    </ul>
  );
}
