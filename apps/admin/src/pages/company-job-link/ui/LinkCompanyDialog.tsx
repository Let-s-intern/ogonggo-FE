import { useState } from 'react';
import { Button, Callout, Modal } from '@ogonggo/ui';
import {
  useAddCompanyJobName,
  useAssignJobsCompany,
  type LinkableCompany,
} from '@/entities/company-job-name/api/companyJobNameApi';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount } from '@/shared/lib/format';
import { CompanyPicker } from './CompanyPicker';

/** 무엇을 연결하는지. */
export type LinkTarget =
  | {
      kind: 'jobs';
      /** 고른 공고. 검색 결과 전체를 골랐으면 보내기 직전에 받는 함수다. */
      ids: number[] | (() => Promise<number[]>);
      count: number;
      /** 고른 공고의 회사명이 하나일 때 그 이름. 여럿이거나 알 수 없으면(검색 결과 전체) 없다. */
      companyName?: string;
    }
  | { kind: 'name'; companyName: string; jobCount: number };

type Scope = 'name' | 'jobs';

export interface LinkCompanyDialogProps {
  target: LinkTarget;
  onClose: () => void;
  /** 연결을 마쳤을 때. 화면에 띄울 결과 문구를 넘긴다. */
  onDone: (message: string) => void;
}

/**
 * 미연결 공고를 기업관 회사에 잇는 창. 회사를 검색해 고르고 적용 범위를 정한다.
 *
 * - 이 회사명 전체(기본): 회사명을 그 회사의 별칭으로 저장한다. 같은 회사명의 기존 공고와 앞으로의 공고가 모두 이어진다.
 *   고른 공고의 회사명이 하나일 때만 고를 수 있다.
 * - 고른 공고만: 그 공고들만 잇고 고정한다. 한 회사명에 여러 계열사 공고가 섞였을 때(`CJ`, `토스`) 쓴다.
 */
export function LinkCompanyDialog({ target, onClose, onDone }: LinkCompanyDialogProps) {
  const [company, setCompany] = useState<LinkableCompany | null>(null);
  const companyName = target.companyName;
  const [scope, setScope] = useState<Scope>(companyName ? 'name' : 'jobs');
  const addName = useAddCompanyJobName();
  const assign = useAssignJobsCompany();
  const isPending = addName.isPending || assign.isPending;
  const error = addName.error ?? assign.error;

  const submit = () => {
    if (!company) {
      return;
    }
    if (scope === 'name' && companyName) {
      addName.mutate(
        { companyId: company.companyId, name: companyName },
        {
          onSuccess: (created) =>
            onDone(
              `'${companyName}'을(를) ${company.name}의 공고 회사명으로 저장했습니다. 공고 ${formatCount(created?.newlyLinkedJobCount ?? 0)}건이 새로 연결됐습니다.`,
            ),
        },
      );
      return;
    }
    if (target.kind === 'jobs') {
      assign.mutate(
        { ids: target.ids, companyId: company.companyId },
        {
          onSuccess: (count) =>
            onDone(`공고 ${formatCount(count)}건을 ${company.name}에 연결하고 고정했습니다.`),
        },
      );
    }
  };

  return (
    <Modal
      open
      title="기업관 회사 연결"
      description={
        target.kind === 'name'
          ? `회사명 '${target.companyName}'의 미연결 공고 ${formatCount(target.jobCount)}건`
          : `고른 공고 ${formatCount(target.count)}건${companyName ? ` · 회사명 '${companyName}'` : ''}`
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-gray-900">1. 기업관 회사</h3>
          <CompanyPicker initialKeyword={companyName} selected={company} onSelect={setCompany} />
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-gray-900">2. 적용 범위</h3>
          <div role="radiogroup" aria-label="적용 범위" className="flex flex-col gap-2">
            <ScopeOption
              checked={scope === 'name'}
              disabled={!companyName}
              onSelect={() => setScope('name')}
              title="이 회사명 전체"
              description={
                companyName
                  ? `'${companyName}'을(를) 이 회사의 공고 회사명(별칭)으로 저장합니다. 같은 회사명의 기존 공고와 앞으로 올라올 공고가 모두 연결됩니다. 제목의 [회사명]이 다른 기업관 회사를 가리키는 공고는 그 회사에 남습니다.`
                  : '고른 공고의 회사명이 하나일 때만 쓸 수 있습니다.'
              }
            />
            {target.kind === 'jobs' ? (
              <ScopeOption
                checked={scope === 'jobs'}
                onSelect={() => setScope('jobs')}
                title="고른 공고만"
                description="고른 공고만 연결하고 고정합니다. 고정한 공고는 자동 규칙이 바꾸지 않습니다. 한 회사명에 여러 계열사 공고가 섞여 있을 때 고릅니다."
              />
            ) : null}
          </div>
        </section>

        {error ? (
          <Callout tone="error">{serverErrorMessage(error) ?? '연결하지 못했습니다.'}</Callout>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isPending}>
            취소
          </Button>
          <Button size="sm" onClick={submit} disabled={!company || isPending}>
            {company ? `${company.name}에 연결` : '연결'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ScopeOption({
  checked,
  disabled = false,
  onSelect,
  title,
  description,
}: {
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onSelect}
      className={`rounded-md border px-3 py-2 text-left ${
        checked ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
      } disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white`}
    >
      <span className="block text-sm font-medium text-gray-900">{title}</span>
      <span className="block pt-0.5 text-xs text-gray-500">{description}</span>
    </button>
  );
}
