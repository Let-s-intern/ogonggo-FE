import type { ReactNode } from 'react';

/**
 * 접힌 드롭다운(PRD 5.1). 비용 효율, 유입 경로별 표, 지표 설명이 쓴다. 제목 줄 오른쪽에 `펼치기`/`접기` 를 글로 적는다.
 * `open` 은 처음 상태다. 값이 바뀌면(플래그를 읽어 온 뒤) 따라가고, 운영자가 직접 열고 닫은 것은 그대로 둔다.
 * `adminOnly` 는 비즈니스 리포트에 나가지 않는 이유를 제목 옆에 적는다. PDF 에는 넣지 않는다.
 */
export function ReportDropdown({
  title,
  adminOnly,
  open,
  children,
}: {
  title: string;
  adminOnly?: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-2xl border border-gray-200 px-5" open={open} data-pdf-block>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-bold text-gray-900 [&::-webkit-details-marker]:hidden">
        <span className="flex flex-wrap items-center gap-2 text-balance">
          {title}
          {adminOnly ? (
            <span
              data-pdf-hide
              className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-800"
            >
              {adminOnly}
            </span>
          ) : null}
        </span>
        <span className="shrink-0 text-[13px] font-medium text-gray-500" data-pdf-hide>
          <span className="group-open:hidden">펼치기</span>
          <span className="hidden group-open:inline">접기</span>
        </span>
      </summary>
      <div className="flex flex-col gap-3.5 pb-5 pt-1">{children}</div>
    </details>
  );
}
