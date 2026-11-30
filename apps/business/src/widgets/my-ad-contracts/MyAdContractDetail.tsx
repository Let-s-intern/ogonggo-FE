'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import {
  enumLabel,
  getMyAdvertisementContract,
  HttpError,
  type MyAdvertisementContractDetailResponse,
  type SuccessResponseMyAdvertisementContractDetailResponse,
} from '@ogonggo/api';
import { Badge, cn } from '@ogonggo/ui';
import { formatDateDots } from '@/shared/lib/localDate';
import { isReportEnabled } from '@/shared/config/reports';
import { StageTrack } from '@/shared/ui/StageTrack';
import { AdReport } from '@/widgets/ad-report/ui/AdReport';
import { isHiddenByAdmin } from '@/widgets/ad-report/model/format';
import { ContractReportSummaryCard } from '@/widgets/ad-report/ui/ContractReportSummaryCard';
import {
  formatPaymentAmount,
  MY_AD_CONTRACTS_HREF,
  STATUS_HINTS,
  STATUS_STEPS,
  statusBadge,
} from './model';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; contract: MyAdvertisementContractDetailResponse }
  | { kind: 'notFound' }
  | { kind: 'error' };

/** 사업자 번호 칸. 하이픈은 가입 화면과 같은 자리(3-2-5, 6-7)에 넣는다. 서버는 숫자만 준다. */
function businessNumberText(contract: MyAdvertisementContractDetailResponse): string | null {
  const { businessNumberType: type, businessNumber: number } = contract;
  if (!type) return null;
  const label = enumLabel('CompanyBusinessNumberType', type);
  if (!number) return label;
  const formatted =
    type === 'CORPORATE_REGISTRATION'
      ? `${number.slice(0, 6)}-${number.slice(6)}`
      : `${number.slice(0, 3)}-${number.slice(3, 5)}-${number.slice(5)}`;
  return `${label} ${formatted}`;
}

/** 붙은 상품 기간을 모두 덮는 기간. 기간이 있는 상품이 없으면 `미정`. */
function adPeriodText(products: MyAdvertisementContractDetailResponse['products']): string {
  const starts = products.flatMap((p) => (p.startDate ? [p.startDate] : [])).sort();
  const ends = products.flatMap((p) => (p.endDate ? [p.endDate] : [])).sort();
  const first = starts[0];
  const last = ends.at(-1);
  return first && last ? `${formatDateDots(first)} ~ ${formatDateDots(last)}` : '미정';
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-3 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="break-words whitespace-pre-wrap text-gray-900">{children ?? '-'}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-lg font-semibold text-gray-950">{title}</h2>
      <dl className="divide-y divide-gray-100 border-y border-gray-100">{children}</dl>
    </section>
  );
}

/**
 * 내 광고 신청 상세(`GET /api/v1/users/me/advertisement-contracts/{contractId}`, BE LC-3590). 신청 폼에 낸 값,
 * 상태, 협의 금액, 운영자가 계약에 넣은 광고 상품을 보인다. 다른 회원의 신청은 BE 가 404 로 준다.
 */
export function MyAdContractDetail({ contractId }: { contractId: number }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ kind: 'loading' });
    (
      getMyAdvertisementContract(
        contractId,
      ) as unknown as Promise<SuccessResponseMyAdvertisementContractDetailResponse>
    )
      .then((response) => {
        if (!active) return;
        setState(response.data ? { kind: 'ready', contract: response.data } : { kind: 'error' });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({
          kind: error instanceof HttpError && error.status === 404 ? 'notFound' : 'error',
        });
      });
    return () => {
      active = false;
    };
  }, [contractId]);

  const back = (
    <Link
      href={MY_AD_CONTRACTS_HREF}
      className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900"
    >
      <span aria-hidden="true" className="icon-[lucide--chevron-left] block size-4" />
      신청 내역
    </Link>
  );

  if (state.kind !== 'ready') {
    return (
      <section className="flex flex-col gap-5">
        <div className="hidden md:block">{back}</div>
        <p
          role={state.kind === 'loading' ? undefined : 'alert'}
          className="rounded-md border border-gray-200 px-4 py-16 text-center text-sm text-gray-500"
        >
          {state.kind === 'loading'
            ? '불러오는 중입니다.'
            : state.kind === 'notFound'
              ? '신청을 찾을 수 없습니다.'
              : '신청을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'}
        </p>
      </section>
    );
  }

  const { contract } = state;
  const badge = statusBadge(contract.status);
  // 신청서가 홍보 목표를 순위대로 보낸 답(ad-application `toRequest`). 없으면 1순위 enum 만 보인다.
  const purposeAnswer = contract.formAnswers?.find((a) => a.key === 'purposePriority');
  const answers = contract.formAnswers?.filter((a) => a.key !== 'purposePriority') ?? [];
  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <div className="hidden md:block">{back}</div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={badge.tone}>{badge.label}</Badge>
          <span className="text-sm text-gray-500">
            신청일 {formatDateDots(contract.registeredAt)}
          </span>
        </div>
        <h1 className="text-2xl font-bold text-gray-950 md:text-3xl">
          {contract.recruitmentTitle}
        </h1>
        <div className="mt-2 max-w-xs">
          <StageTrack steps={STATUS_STEPS[contract.status]} />
        </div>
        <p className={cn('text-sm', STATUS_HINTS[contract.status].className)}>
          {STATUS_HINTS[contract.status].text}
        </p>
      </header>

      {/* 위계(2026-11-19 사용자): 계약 정보 → 계약 전체 성과 → 광고 상품(누르면 리포트) → 신청서 원문. */}
      <section aria-labelledby="contract-facts-title">
        <h2 id="contract-facts-title" className="sr-only">
          계약 정보
        </h2>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl border border-gray-200 p-5 md:grid-cols-4">
          {(
            [
              [
                '홍보 유형',
                enumLabel('AdvertisementContractPromotionTarget', contract.promotionTarget),
              ],
              ['기업명', contract.companyName],
              ['협의 금액', formatPaymentAmount(contract.paymentAmount)],
              ['광고 기간', adPeriodText(contract.products)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 truncate font-semibold text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-gray-500">
          광고 기간은 상품의 게시 기간이에요. 리포트는 게시 기간 동안의 데이터만 집계돼요.
        </p>
      </section>

      {/* 운영자가 상품을 붙인 계약만 성과가 있다. 합칠 상품이 없으면 합계는 스스로 숨는다. */}
      {contract.products.length > 0 ? (
        <>
          {/* 운영자가 리포트를 끈 상품만 있는 계약은 합계도 그리지 않는다. 합계에는 서버가 그 상품을 뺀다. */}
          {isReportEnabled && contract.products.some((product) => !isHiddenByAdmin(product)) ? (
            <ContractReportSummaryCard contractId={contract.id} />
          ) : null}
          <AdReport
            contractId={contract.id}
            companyName={contract.companyName}
            products={contract.products}
          />
        </>
      ) : null}

      {/* 신청서 원문. 상품이 붙은 계약은 위 숫자가 먼저라 접어 두고, 아직 상품이 없으면 펼쳐 둔다. */}
      <details open={contract.products.length === 0} className="group flex flex-col">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg py-2 text-lg font-semibold text-gray-950 [&::-webkit-details-marker]:hidden">
          신청서 내용
          <span
            aria-hidden="true"
            className="icon-[lucide--chevron-down] block size-5 text-gray-400 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="mt-4 flex flex-col gap-8">
          <Section title="공고 정보">
            <Row label="홍보 유형">
              {enumLabel('AdvertisementContractPromotionTarget', contract.promotionTarget)}
            </Row>
            <Row label="기업명">{contract.companyName}</Row>
            <Row label="공고·지원 링크">
              <a
                href={contract.recruitmentUrl ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 underline"
              >
                {contract.recruitmentUrl}
              </a>
            </Row>
            <Row label="모집 마감일">
              {contract.recruitmentDeadline ? formatDateDots(contract.recruitmentDeadline) : '-'}
            </Row>
          </Section>

          <Section title="광고 신청 내역">
            <Row label="예정 예산">
              {contract.budgetAmount != null
                ? `${contract.budgetAmount.toLocaleString('ko-KR')}원`
                : null}
            </Row>
            <Row label="홍보 목표">
              {purposeAnswer ? (
                <ol className="flex flex-col gap-1">
                  {purposeAnswer.value.split('\n').map((line) => {
                    // `1순위 폭넓은 노출 확보` 를 순위와 문구로 나눠, 문구가 길면 문구끼리 줄을 맞춘다.
                    const [rank, ...rest] = line.split(' ');
                    return (
                      <li key={line} className="flex items-start gap-2">
                        <span className="shrink-0 font-semibold whitespace-nowrap text-blue-600">
                          {rank}
                        </span>
                        <span className="min-w-0 break-keep">{rest.join(' ')}</span>
                      </li>
                    );
                  })}
                </ol>
              ) : contract.purpose ? (
                enumLabel('AdvertisementContractPurpose', contract.purpose)
              ) : (
                '-'
              )}
            </Row>
            {/* 신청서에서 칸이 따로 없는 문항의 답. 이 값이 생기기 전 신청은 없어서 아래 일정 요청에 그대로 있다. */}
            {answers.map((answer) => (
              <Row key={answer.key} label={answer.label}>
                {answer.value}
              </Row>
            ))}
            {/* 상품을 고르지 않은 신청은 카테고리가 없다. */}
            {contract.categories.length > 0 && (
              <Row label="희망 카테고리">
                {contract.categories
                  .map((category) => enumLabel('AdvertisementProductCategory', category))
                  .join(', ')}
              </Row>
            )}
            <Row label="일정 요청">{contract.scheduleRequest}</Row>
            <Row label="추가 요청">{contract.advertisementRequest}</Row>
            <Row label="협의 금액">{formatPaymentAmount(contract.paymentAmount)}</Row>
            {/* 상품이 붙으면 위 `광고 상품` 목록이 보여 준다. */}
            {contract.products.length === 0 ? (
              <Row label="광고 상품">담당자 확인 후 정해집니다.</Row>
            ) : null}
          </Section>

          <Section title="담당자·계약">
            <Row label="담당자">{contract.managerName}</Row>
            <Row label="이메일">{contract.email}</Row>
            <Row label="연락처">{contract.phoneNumber}</Row>
            <Row label="사업자 번호">{businessNumberText(contract)}</Row>
            <Row label="계산서 발행">
              {contract.invoiceMethod
                ? enumLabel('AdvertisementContractInvoiceMethod', contract.invoiceMethod)
                : '-'}
            </Row>
            <Row label="소재 준비">
              {contract.creativeMethod
                ? enumLabel('AdvertisementContractCreativeMethod', contract.creativeMethod)
                : '-'}
            </Row>
          </Section>
        </div>
      </details>
    </section>
  );
}
