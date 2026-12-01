import {
  Callout,
  Card,
  CardDescription,
  CardTitle,
  DataTable,
  Toggle,
  type DataTableColumn,
} from '@ogonggo/ui';
import {
  useFeatureFlags,
  useUpdateFeatureFlag,
  type FeatureFlag,
} from '@/entities/feature-flag/api/useFeatureFlags';
import { groupFeatureFlags } from '@/entities/feature-flag/model/groups';
import { formatDateTime } from '@/shared/lib/format';
import { PageHeader } from '@/widgets/page-header';

/**
 * 기능 플래그. 코드가 key 로 읽어 화면이나 기능을 켜고 끈다. 스위치를 누르면 바로 저장하고(별도 저장 버튼 없음) 목록을
 * 다시 읽는다. 저장에 실패하면 스위치가 원래 값으로 돌아오고 오류를 알린다.
 *
 * 플래그를 새로 만드는 기능은 없다. 새 플래그는 그 플래그를 읽는 기능의 배포 SQL 로 들어온다(PRD D1).
 *
 * 플래그가 늘어 한 표로는 어느 화면 것인지 읽기 어려워져, 영역별 그룹(`공고 목록·카드`·`광고 리포트`·`리포트 판매`·`기타`)
 * 으로 나눠 그룹마다 제목·개수와 표를 둔다(2026-12-01 PRD F3). 그룹 규칙은 `entities/feature-flag/model/groups.ts` 에 있다.
 * 표의 칸과 스위치 동작은 그룹으로 나누기 전과 같다.
 */
export function FeatureFlagsPage() {
  const { data, isPending, isError } = useFeatureFlags();
  const updateMutation = useUpdateFeatureFlag();

  /*
   * 그룹마다 표가 따로라 칸 폭이 내용 따라 제각각이면 그룹 사이 세로줄이 어긋난다. 설명 칸만 늘어나게 두고 나머지는
   * 폭을 고정해 그룹이 달라도 같은 칸이 같은 자리에 오게 한다.
   */
  const columns: DataTableColumn<FeatureFlag>[] = [
    {
      key: 'key',
      header: '이름',
      width: 'w-72',
      render: (row) => <code className="font-mono text-[13px] text-gray-900">{row.key}</code>,
    },
    {
      key: 'description',
      header: '설명',
      render: (row) => row.description,
    },
    {
      key: 'enabled',
      header: '상태',
      width: 'w-32',
      render: (row) => {
        // 요청이 가 있는 동안에는 누른 값을 먼저 보이고, 실패하면 이 값이 사라져 원래 값으로 돌아온다.
        const pending = updateMutation.isPending && updateMutation.variables?.key === row.key;
        const checked = pending ? updateMutation.variables.enabled : row.enabled;
        return (
          <Toggle
            checked={checked}
            disabled={updateMutation.isPending}
            label={checked ? '켜짐' : '꺼짐'}
            onChange={(enabled) => updateMutation.mutate({ key: row.key, enabled })}
          />
        );
      },
    },
    {
      key: 'updatedAt',
      header: '마지막 변경',
      width: 'w-56',
      render: (row) => (
        <span className="text-sm text-gray-600">
          {formatDateTime(row.updatedAt)}
          {row.updatedBy == null ? '' : ` · 회원 ${row.updatedBy}`}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Feature Flag" />
      <Card>
        <CardTitle>기능 플래그</CardTitle>
        <CardDescription className="pt-1">
          바꾼 값은 최대 30초 뒤 서비스에 반영됩니다.
        </CardDescription>

        {updateMutation.isError ? (
          <Callout tone="error" className="mt-4">
            {updateMutation.variables?.key ?? '플래그'}를 바꾸지 못했습니다. 잠시 뒤 다시 시도해
            주세요.
          </Callout>
        ) : null}

        <div className="pt-4">
          {isPending ? (
            <p className="text-sm text-gray-500">불러오는 중입니다.</p>
          ) : isError || !data ? (
            <Callout tone="error">기능 플래그를 불러오지 못했습니다.</Callout>
          ) : data.length === 0 ? (
            <p className="text-sm text-gray-500">등록된 플래그가 없습니다.</p>
          ) : (
            <div className="flex flex-col gap-8">
              {groupFeatureFlags(data).map((group) => {
                const headingId = `feature-flag-group-${group.id}`;
                return (
                  <section key={group.id} aria-labelledby={headingId}>
                    <h3
                      id={headingId}
                      className="flex items-center gap-2 pb-3 text-base font-bold text-gray-900"
                    >
                      {group.title}
                      <span className="text-sm font-medium text-gray-400">
                        {group.items.length}
                      </span>
                    </h3>
                    <DataTable
                      columns={columns}
                      rows={group.items}
                      rowKey={(row) => row.key}
                      emptyMessage="등록된 플래그가 없습니다."
                    />
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
