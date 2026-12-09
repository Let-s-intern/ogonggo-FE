import type { ContractProductReport } from '@/entities/advertisement-contract/api/useContractReport';
import { comparisonRowsOf, totalColumnOf, type ComparisonRow } from '../lib/reportComparison';
import { countedRanges, isBannerReport, showsDetail } from '../lib/reportFormat';

const VERSUS_TONE: Record<ComparisonRow['tone'], string> = {
  plain: 'text-gray-500',
  up: 'text-blue-600',
  down: 'text-gray-500',
};

/**
 * 01 성과 비교 표(PRD 5.1). 머리줄에 공고 전체, 광고 구좌, 공고 전체 대비. 세로로 지표를 놓는다. 지원 전환율 행(KPI)은 배경색으로
 * 강조한다. 값이 없으면 대시, 0 은 0 이다. 숫자는 줄이 끊기지 않게 한 줄로 두고, 표가 좁은 화면보다 넓으면 가로로 민다.
 */
export function ReportComparison({ report }: { report: ContractProductReport }) {
  const banner = isBannerReport(report);
  const rows = comparisonRowsOf(report);
  const total = totalColumnOf(report);
  const ownLabel = banner ? '배너' : '광고 카드';
  const totalEmpty = report.targets.length > 0 && total.impressions === null;
  const ranges = countedRanges(report);

  return (
    <>
      <div className="overflow-x-auto rounded-2xl border border-gray-200">
        <table
          className="w-full min-w-[640px] border-collapse text-sm [font-variant-numeric:tabular-nums]"
          aria-label="공고 전체와 광고 구좌 성과 비교"
        >
          <thead>
            <tr className="bg-gray-50 text-[13px] font-medium text-gray-600">
              <th scope="col" className="px-4 py-3 text-left align-bottom font-medium">
                지표
              </th>
              <th scope="col" className="px-4 py-3 text-right align-bottom font-medium">
                공고 전체
                <span className="mt-0.5 block text-xs font-normal text-gray-500">
                  모든 경로 합계
                </span>
                <span className="block text-xs font-normal text-gray-500">{ranges.total}</span>
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-right align-bottom font-medium text-blue-700"
              >
                광고 구좌
                <span className="mt-0.5 block text-xs font-normal text-gray-500">
                  {ownLabel}로 들어온 것만
                </span>
                <span className="block text-xs font-normal text-gray-500">{ranges.ad}</span>
              </th>
              <th scope="col" className="px-4 py-3 text-right align-bottom font-medium">
                공고 전체 대비
                <span className="mt-0.5 block text-xs font-normal text-gray-500">
                  개수는 비중, 비율은 차이
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className={row.kpi ? 'bg-blue-50 font-bold' : undefined}>
                <th
                  scope="row"
                  className={`whitespace-nowrap border-t border-gray-200 px-4 py-3.5 text-left text-[15px] ${row.kpi ? 'font-bold' : 'font-semibold'} text-gray-900`}
                >
                  {row.label}
                  <span className="mt-0.5 block text-xs font-normal text-gray-500">{row.sub}</span>
                </th>
                <td className="whitespace-nowrap border-t border-gray-200 px-4 py-3.5 text-right">
                  {row.total}
                </td>
                <td className="whitespace-nowrap border-t border-gray-200 px-4 py-3.5 text-right font-bold text-blue-700">
                  {row.ad}
                </td>
                <td
                  className={`whitespace-nowrap border-t border-gray-200 px-4 py-3.5 text-right ${VERSUS_TONE[row.tone]}`}
                >
                  {row.versus}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex list-none flex-col gap-1 text-xs text-gray-500">
        <li>값이 없는 칸은 대시(-)예요. 0은 센 결과가 0이라는 뜻이에요.</li>
        {banner ? (
          <li>
            배너는 대상 공고가 없을 수 있어 공고 전체 대비는 비워 둬요.
            {showsDetail(report)
              ? ''
              : ' 배너 링크가 공고 상세가 아니어서 조회와 지원하기 클릭은 세지 않아요.'}
          </li>
        ) : null}
        {totalEmpty ? (
          <li>
            공고 전체의 노출, 도달, 평균 빈도는 공고 카드 노출을 모으기 시작한 날부터 있어요. 기간이
            그 앞에 걸리면 대시예요. 기간을 뒤로 좁히면 값이 나와요.
          </li>
        ) : null}
        {report.targets.length > 1 ? (
          <li>
            대상 공고가 여러 개라 서로 다른 사람 수(도달, 조회한 사람)와 평균 빈도는 합치지
            않았어요.
          </li>
        ) : null}
        {report.targets.length === 0 ? (
          <li>연결한 광고할 공고가 없어요. 위 계약 정보의 광고할 공고에서 연결하세요.</li>
        ) : null}
      </ul>
    </>
  );
}
