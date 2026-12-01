import type { ReactNode } from 'react';
import type { ContractProductReport } from '@/entities/advertisement-contract/api/useContractReport';
import {
  addDays,
  formatDate,
  formatPeriodShort,
  inclusiveDays,
  publicationPeriodOf,
  todayKst,
} from '../lib/reportFormat';

/** 줄이 기간 한가운데서 끊기지 않게 한 덩어리로 둔다. */
function Period({ children }: { children: string }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

function PeriodItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-1 flex flex-wrap gap-x-1.5 text-[15px] font-bold text-gray-900">
        {children}
      </dd>
    </div>
  );
}

/**
 * 리포트 머리(PRD 5.1). 광고 위치와 광고주, 공고 제목, 광고 게시 기간, 공고 게시 기간, 리포트 기준 기간, 광고 게시 진행이다.
 * 값을 모르는 칸은 대시다. 상단 도구(기간 입력, CSV, PDF)는 이 카드 밖에 있다.
 */
export function ReportHeaderCard({
  companyName,
  report,
}: {
  companyName: string;
  report: ContractProductReport;
}) {
  const { product } = report;
  const publication = publicationPeriodOf(report);
  const today = todayKst();
  const adDays = inclusiveDays(product.startDate, product.endDate);
  const elapsed = Math.min(adDays, inclusiveDays(product.startDate, today));
  const publicationDays = publication?.end
    ? inclusiveDays(publication.start, publication.end)
    : null;
  const notCollected = report.from < report.collectedSince;
  const dayBeforeCollection = addDays(report.collectedSince, -1);
  const lastUncollected = dayBeforeCollection < report.to ? dayBeforeCollection : report.to;
  const titles =
    report.targets.length > 0
      ? report.targets.map(
          (target) => `${target.targetType === 'BOOTCAMP' ? '[부트캠프] ' : ''}${target.title}`,
        )
      : [product.name];

  return (
    <div
      className="flex flex-wrap justify-between gap-6 rounded-2xl border border-gray-200 p-6"
      data-pdf-block
    >
      <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-3.5">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
            {product.name}
          </span>
          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-700">
            광고주 {companyName}
          </span>
        </div>
        <h2 className="text-balance text-[26px] font-extrabold leading-snug tracking-tight text-gray-900">
          {titles.map((title) => (
            <span key={title} className="block">
              {title}
            </span>
          ))}
        </h2>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-x-6 gap-y-3.5">
          <PeriodItem label="광고 게시 기간">
            <Period>{formatPeriodShort(product.startDate, product.endDate)}</Period>
            <Period>{`(${adDays}일)`}</Period>
          </PeriodItem>
          <PeriodItem label="공고 게시 기간">
            <Period>
              {publication ? formatPeriodShort(publication.start, publication.end) : '-'}
            </Period>
            {publicationDays !== null ? <Period>{`(${publicationDays}일)`}</Period> : null}
          </PeriodItem>
          <PeriodItem label="리포트 기준 기간">
            <Period>{formatPeriodShort(report.from, report.to)}</Period>
          </PeriodItem>
        </dl>
      </div>
      <div className="flex max-w-80 flex-[1_1_240px] flex-col justify-center gap-2.5">
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">광고 게시 진행</span>
          <span className="font-bold [font-variant-numeric:tabular-nums]">
            {elapsed}일 / {adDays}일
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full bg-blue-600"
            style={{ width: `${adDays > 0 ? Math.round((elapsed / adDays) * 100) : 0}%` }}
          />
        </div>
        {report.to >= today ? (
          <p className="text-pretty text-[13px] leading-relaxed text-gray-500">
            {formatDate(report.to).slice(5)} 수치는 오늘 집계 중이라 하루치가 다 반영되지 않았어요.
          </p>
        ) : null}
        {notCollected ? (
          <p className="text-pretty text-[13px] leading-relaxed text-gray-500">
            {formatPeriodShort(report.from, lastUncollected)}은 집계 전이라 숫자가 없어요.
          </p>
        ) : null}
      </div>
    </div>
  );
}
