import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Callout, Card, CardTitle, ConfirmDelete, Input, Select } from '@ogonggo/ui';
import { useSalesLeadSearch } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import {
  useChangeContractSalesLead,
  useDeleteManualContract,
  useRevenueContracts,
  useUpdateManualContract,
} from '@/entities/sales-revenue/api/useRevenueContracts';
import type { RevenueContract } from '@/entities/sales-revenue/model/revenueContract';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/** 계약 상세가 직접 추가 계약에서 읽는 칸. 상세 응답(생성 타입)에 아직 없는 칸이라 손 타입으로 받는다. */
export interface ManualContractDetail {
  id: number;
  companyName: string;
  recruitmentTitle: string;
  periodStartDate?: string | null;
  periodEndDate?: string | null;
  memo?: string | null;
  legacyId?: string | null;
  salesLeadId?: number | null;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="break-words whitespace-pre-wrap text-gray-900">{children ?? '-'}</dd>
    </div>
  );
}

/**
 * 직접 추가 계약의 계약 정보(PRD `prd-sales-contract-revenue.md` 3장). 신청서가 없어 회사명·계약 이름·기간·메모·리드 연결을
 * 이 카드에서 보고 고치며, 계약을 지운다. 상태·결제 금액은 옆 카드(광고 신청 계약과 같은 카드)에서 고친다.
 *
 * 리드 연결 요약(회사명·이름)은 매출 목록(`useRevenueContracts`)의 같은 계약에서 읽는다. 상세 응답에는 연결 id 만 있다.
 */
export function ManualContractCard({ contract }: { contract: ManualContractDetail }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const row = useRevenueContracts().data?.find((item) => item.id === contract.id);
  const remove = useDeleteManualContract();

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <CardTitle>계약 정보 · 직접 추가</CardTitle>
        {editing ? null : (
          <div className="flex gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              고치기
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDeleting(true)}>
              지우기
            </Button>
          </div>
        )}
      </div>
      {editing ? (
        <ManualContractEditForm contract={contract} onClose={() => setEditing(false)} />
      ) : (
        <dl className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
          <Row label="경로">직접 추가</Row>
          <Row label="회사명">{contract.companyName}</Row>
          <Row label="계약 이름">{contract.recruitmentTitle}</Row>
          <Row label="기간">
            {contract.periodStartDate || contract.periodEndDate
              ? `${contract.periodStartDate ?? ''} ~ ${contract.periodEndDate ?? ''}`
              : null}
          </Row>
          <Row label="메모">{contract.memo || null}</Row>
          <Row label="리드·고객사">
            <LeadLink row={row} salesLeadId={contract.salesLeadId ?? null} />
          </Row>
          {contract.legacyId ? <Row label="옛 딜 id">{contract.legacyId}</Row> : null}
        </dl>
      )}
      {editing ? null : (
        <LeadPicker contractId={contract.id} linked={contract.salesLeadId != null} />
      )}
      <ConfirmDelete
        open={deleting}
        targetName={`${contract.companyName} · ${contract.recruitmentTitle}`}
        description="직접 추가 계약을 지우면 매출 표와 대시보드에서도 빠져요."
        isDeleting={remove.isPending}
        errorMessage={
          remove.isError
            ? (serverErrorMessage(remove.error) ?? '계약을 지우지 못했습니다.')
            : undefined
        }
        onConfirm={() =>
          remove.mutate(contract.id, {
            onSuccess: () => navigate('/business/advertisement-contracts'),
          })
        }
        onClose={() => setDeleting(false)}
      />
    </Card>
  );
}

function LeadLink({ row, salesLeadId }: { row?: RevenueContract; salesLeadId: number | null }) {
  if (salesLeadId === null) return null;
  const lead = row?.salesLead;
  return (
    <Link
      to={`/sales/board?lead=${salesLeadId}`}
      target="_blank"
      className="text-blue-700 hover:underline"
    >
      {lead ? `${lead.companyName}${lead.name ? ` · ${lead.name}` : ''}` : `리드 #${salesLeadId}`}
    </Link>
  );
}

/** 리드·고객사 연결 바꾸기. 찾아서 고르거나 연결을 지운다. */
function LeadPicker({ contractId, linked }: { contractId: number; linked: boolean }) {
  const [keyword, setKeyword] = useState('');
  const [picked, setPicked] = useState('');
  const leads = useSalesLeadSearch(keyword);
  const change = useChangeContractSalesLead();
  const save = (salesLeadId: number | null) =>
    change.mutate(
      { id: contractId, salesLeadId },
      {
        onSuccess: () => {
          setKeyword('');
          setPicked('');
        },
      },
    );

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="연결할 리드·고객사 찾기"
          placeholder="리드·고객사 찾기"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPicked('');
          }}
          className="h-9 w-48 text-sm"
        />
        <Select
          aria-label="연결할 리드·고객사"
          options={[
            {
              value: '',
              label: keyword.trim()
                ? leads.isFetching
                  ? '찾는 중'
                  : `${leads.data?.items.length ?? 0}건 중 고르기`
                : '찾을 이름을 적으세요',
            },
            ...(leads.data?.items ?? []).map((lead) => ({
              value: String(lead.id),
              label: salesLeadDisplayName(lead),
            })),
          ]}
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
          className="h-9 w-56 text-sm"
        />
        <Button
          size="sm"
          disabled={!picked || change.isPending}
          onClick={() => save(Number(picked))}
        >
          연결
        </Button>
        {linked ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={change.isPending}
            onClick={() => save(null)}
          >
            연결 지우기
          </Button>
        ) : null}
      </div>
      {change.isError ? (
        <Callout tone="error">
          {serverErrorMessage(change.error) ?? '연결을 바꾸지 못했습니다.'}
        </Callout>
      ) : null}
    </div>
  );
}

/** 회사명·계약 이름·기간·메모 고치기. 바뀐 칸만 보낸다. */
function ManualContractEditForm({
  contract,
  onClose,
}: {
  contract: ManualContractDetail;
  onClose: () => void;
}) {
  const update = useUpdateManualContract();
  const [companyName, setCompanyName] = useState(contract.companyName);
  const [title, setTitle] = useState(contract.recruitmentTitle);
  const [start, setStart] = useState(contract.periodStartDate ?? '');
  const [end, setEnd] = useState(contract.periodEndDate ?? '');
  const [memo, setMemo] = useState(contract.memo ?? '');
  const periodValid = !start || !end || start <= end;
  const ready = companyName.trim() !== '' && title.trim() !== '' && periodValid;

  const changed = {
    ...(companyName.trim() !== contract.companyName ? { companyName: companyName.trim() } : {}),
    ...(title.trim() !== contract.recruitmentTitle ? { recruitmentTitle: title.trim() } : {}),
    ...((start || null) !== (contract.periodStartDate ?? null)
      ? { periodStartDate: start || null }
      : {}),
    ...((end || null) !== (contract.periodEndDate ?? null) ? { periodEndDate: end || null } : {}),
    ...((memo.trim() || null) !== (contract.memo ?? null) ? { memo: memo.trim() || null } : {}),
  };

  return (
    <form
      className="mt-3 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || update.isPending) return;
        if (Object.keys(changed).length === 0) {
          onClose();
          return;
        }
        update.mutate({ id: contract.id, fields: changed }, { onSuccess: onClose });
      }}
    >
      <label className="flex flex-col gap-1 text-sm text-gray-500">
        회사명
        <Input
          value={companyName}
          maxLength={150}
          onChange={(event) => setCompanyName(event.target.value)}
          className="h-9 text-sm"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-gray-500">
        계약 이름
        <Input
          value={title}
          maxLength={255}
          onChange={(event) => setTitle(event.target.value)}
          className="h-9 text-sm"
        />
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm text-gray-500">
          기간 시작일
          <Input
            type="date"
            value={start}
            max={end || undefined}
            onChange={(event) => setStart(event.target.value)}
            className="h-9 text-sm"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-gray-500">
          기간 종료일
          <Input
            type="date"
            value={end}
            min={start || undefined}
            onChange={(event) => setEnd(event.target.value)}
            className="h-9 text-sm"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm text-gray-500">
        메모
        <textarea
          value={memo}
          maxLength={2000}
          rows={3}
          onChange={(event) => setMemo(event.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
      </label>
      {!periodValid ? (
        <p className="text-xs text-error">종료일은 시작일보다 앞설 수 없어요.</p>
      ) : null}
      {update.isError ? (
        <Callout tone="error">
          {serverErrorMessage(update.error) ?? '계약을 저장하지 못했습니다.'}
        </Callout>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!ready || update.isPending}>
          {update.isPending ? '저장 중' : '저장'}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onClose}>
          취소
        </Button>
      </div>
    </form>
  );
}
