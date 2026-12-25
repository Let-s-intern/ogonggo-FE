import { type FormEvent, useState } from 'react';
import {
  ActionAlert,
  Button,
  Callout,
  DataTable,
  Input,
  Modal,
  type DataTableColumn,
} from '@ogonggo/ui';
import {
  useAddCompanyJobName,
  useCompanyJobNames,
  useDeleteCompanyJobName,
  type CompanyJobNames,
  type LinkableCompany,
} from '@/entities/company-job-name/api/companyJobNameApi';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { formatCount, formatDate } from '@/shared/lib/format';
import { CompanyPicker } from './CompanyPicker';

type JobName = CompanyJobNames['items'][number];

/**
 * 회사별 별칭 보기. 기업관 회사를 골라 그 회사의 공고 회사명(별칭)을 보고 더하거나 지운다. 별칭을 지우면 그 이름으로
 * 이어졌던 공고가 규칙대로 다시 정해진다(직접 지정해 고정한 공고는 그대로).
 *
 * 삭제는 한 번 더 묻는다. 누르자마자 지워지면 연결된 공고가 한꺼번에 풀리는데 되돌리려면 이름을 다시 쳐서 더해야 한다.
 * 문구를 입력하는 삭제 확인(`ConfirmDelete`)은 쓰지 않았다 — 다시 더하면 돌아오는 일이라 그만큼 무겁지 않다.
 */
export function CompanyAliasesView() {
  const [company, setCompany] = useState<LinkableCompany | null>(null);
  const { data, isPending, isError } = useCompanyJobNames(company?.companyId ?? null);
  const addName = useAddCompanyJobName();
  const deleteName = useDeleteCompanyJobName();
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<JobName | null>(null);
  const [alert, setAlert] = useState<{ message: string; nonce: number } | null>(null);
  const notify = (message: string) => setAlert({ message, nonce: Date.now() });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!company || !trimmed) {
      return;
    }
    addName.mutate(
      { companyId: company.companyId, name: trimmed },
      {
        onSuccess: (created) => {
          setName('');
          notify(
            `'${trimmed}'을(를) 더했습니다. 공고 ${formatCount(created?.newlyLinkedJobCount ?? 0)}건이 새로 연결됐습니다.`,
          );
        },
      },
    );
  };

  const columns: DataTableColumn<JobName>[] = [
    { key: 'name', header: '공고 회사명(별칭)', render: (row) => row.name },
    { key: 'note', header: '메모', render: (row) => row.note ?? '-' },
    {
      key: 'linkedJobCount',
      header: '연결된 공고',
      align: 'right',
      width: 'w-28',
      render: (row) => formatCount(row.linkedJobCount),
    },
    {
      key: 'createdAt',
      header: '등록일',
      width: 'w-32',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'actions',
      header: '',
      width: 'w-24',
      render: (row) => (
        <Button
          size="sm"
          variant="ghost"
          className="text-red-600 hover:bg-red-50"
          disabled={deleteName.isPending}
          onClick={() => {
            deleteName.reset();
            setDeleting(row);
          }}
        >
          삭제
        </Button>
      ),
    },
  ];

  return (
    <>
      {alert ? (
        <ActionAlert message={alert.message} nonce={alert.nonce} onDismiss={() => setAlert(null)} />
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-gray-900">기업관 회사</h2>
          <CompanyPicker
            selected={company}
            onSelect={(next) => {
              setCompany(next);
              addName.reset();
              deleteName.reset();
            }}
          />
        </section>
        <section className="flex min-w-0 flex-col gap-3">
          {company ? (
            <>
              <div>
                <h2 className="text-base font-bold text-gray-900">{company.name}</h2>
                <p className="text-sm text-gray-500">
                  {data?.legalName ?? company.legalName ?? '-'} · 이름과 법인명은 별칭 없이도
                  연결됩니다.
                </p>
              </div>
              <form onSubmit={submit} className="flex items-center gap-2">
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="공고에 적힌 회사명 (예: NAVER)"
                  aria-label="더할 공고 회사명"
                  maxLength={150}
                  className="h-9 w-80 text-sm"
                />
                <Button type="submit" size="sm" disabled={!name.trim() || addName.isPending}>
                  별칭 추가
                </Button>
              </form>
              {addName.isError ? (
                <Callout tone="error">
                  {serverErrorMessage(addName.error) ?? '별칭을 더하지 못했습니다.'}
                </Callout>
              ) : null}
              {isError ? (
                <Callout tone="error">별칭을 불러오지 못했습니다.</Callout>
              ) : (
                <DataTable
                  columns={columns}
                  rows={data?.items ?? []}
                  rowKey={(row) => row.id}
                  isLoading={isPending}
                  emptyMessage="등록된 별칭이 없습니다."
                />
              )}
            </>
          ) : (
            <p className="rounded-md bg-gray-50 px-4 py-10 text-center text-sm text-gray-500">
              왼쪽에서 기업관 회사를 검색해 고르면 그 회사의 공고 회사명(별칭)이 보입니다.
            </p>
          )}
        </section>
      </div>
      {company && deleting ? (
        <Modal
          open
          title="별칭 삭제"
          description={`${company.name}의 공고 회사명 '${deleting.name}'`}
          onClose={() => setDeleting(null)}
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-gray-700">
              이 이름으로 연결된 공고 {formatCount(deleting.linkedJobCount)}건이 규칙대로 다시
              정해집니다. 다른 이름으로 이어지지 않으면 미연결로 돌아갑니다. 직접 지정해 고정한
              공고는 그대로입니다.
            </p>
            {deleteName.isError ? (
              <Callout tone="error">
                {serverErrorMessage(deleteName.error) ?? '별칭을 지우지 못했습니다.'}
              </Callout>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleting(null)}
                disabled={deleteName.isPending}
              >
                취소
              </Button>
              <Button
                size="sm"
                className="bg-error hover:bg-red-600 disabled:bg-red-200"
                disabled={deleteName.isPending}
                onClick={() =>
                  deleteName.mutate(
                    { companyId: company.companyId, id: deleting.id },
                    {
                      onSuccess: () => {
                        setDeleting(null);
                        notify(`'${deleting.name}'을(를) 지웠습니다.`);
                      },
                    },
                  )
                }
              >
                삭제
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
