import { useState, type FormEvent } from 'react';
import { enumLabel } from '@ogonggo/api';
import { Button, Callout, Input, Modal, Tabs } from '@ogonggo/ui';
import {
  useSalesDealOptions,
  useSaveSalesDealOptions,
} from '@/entities/sales-deal/api/useSalesDeals';
import { DealStageEditor } from '@/entities/sales-deal/ui/DealStageEditor';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import {
  useCreateSalesOption,
  useReorderSalesOptions,
} from '@/entities/sales-option/api/useSalesOptionMutations';
import type { SalesOptionKind } from '@/entities/sales-option/model/options';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { SALES_OPTION_NAME_MAX_LENGTH, SalesOptionRow } from './SalesOptionRow';

/**
 * 탭 순서. 딜 단계, 리드 영업 단계(`STAGE`) 다음에 메모·연락 칸을 둔다. 서버 목록의 종류 순서와는 다르다.
 * 영업 단계는 리드 칸반과 리드 표 단계 칸이 다시 써서 탭을 되살렸다(2026-12-17 사용자). 첫 연락 수단(`SOURCE`)은 세일즈 화면에서
 * 숨겨 탭도 두지 않는다(2026-12-08 사용자). 카테고리(`CATEGORY`)는 리드 표 사용자 열 `카테고리`로 옮겨 선택지를 그 열의 칸
 * 메뉴에서 고치므로 탭을 두지 않는다(2026-12-17 사용자). 두 옵션은 서버에 그대로 있다.
 */
const KINDS: readonly SalesOptionKind[] = ['STAGE', 'NOTE_CHANNEL', 'CONTACT_CHANNEL'];

/** 딜 단계 탭. 세일즈 옵션이 아니라 딜 옵션(`/sales-deals/options`)이다. */
const DEAL_STAGE = 'DEAL_STAGE';
type Tab = SalesOptionKind | typeof DEAL_STAGE;

/**
 * 종류 이름은 enum 카탈로그(codegen 스냅숏)에서 읽는다(`첫 연락 수단`, `추가 연락수단`). 단계만 카탈로그가 `단계` 라 딜 단계와
 * 갈리게 `영업 단계` 로 적는다.
 */
const kindLabel = (kind: SalesOptionKind) =>
  kind === 'STAGE' ? '영업 단계' : enumLabel('SalesOptionKind', kind);

const TAB_ITEMS: { value: Tab; label: string }[] = [
  { value: DEAL_STAGE, label: '딜 단계' },
  ...KINDS.map((kind) => ({ value: kind, label: kindLabel(kind) })),
];

export interface SalesOptionSettingsModalProps {
  onClose: () => void;
}

/**
 * 세일즈 옵션 설정. 딜 단계·영업 단계·메모 채널·추가 연락수단을 종류별 탭에서 추가, 이름 수정, 순서 변경, 삭제한다.
 * 딜 단계의 순서가 기본 칸반의, 영업 단계의 순서가 영업 단계 리드 칸반의 칸 순서다. 회원·리드·고객사 페이지 머리의 `옵션 설정`
 * 버튼이 연다(2026-12-17 사용자, 세일즈 보드에서 옮김).
 *
 * 저장 버튼을 따로 두지 않고 누를 때마다 바로 서버에 보낸다. 순서 변경 API 가 그 종류의 id 전부를 받고, 삭제는 쓰는 수를
 * 서버가 그때 보고 막아서, 모아 뒀다가 한꺼번에 보내면 어느 동작이 거절됐는지 운영자에게 짚어 줄 수 없다. 그래서 맨 위에
 * 바로 저장된다는 말을 둔다. 닫기는 모달 제목 줄의 닫기 버튼이다.
 */
export function SalesOptionSettingsModal({ onClose }: SalesOptionSettingsModalProps) {
  const [tab, setTab] = useState<Tab>(DEAL_STAGE);

  return (
    <Modal
      open
      title="옵션 설정"
      description="바꾼 내용은 바로 저장되고 세일즈 보드와 선택 칸에 반영됩니다."
      onClose={onClose}
      className="w-[min(44rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto"
    >
      <Tabs items={TAB_ITEMS} value={tab} onValueChange={setTab} aria-label="옵션 종류" />
      {/* 탭을 바꾸면 입력 중이던 이름과 오류를 버린다. 다른 종류의 오류가 남아 있으면 엉뚱한 탭에서 보인다. */}
      {tab === DEAL_STAGE ? <DealStageSettings /> : <SalesOptionList key={tab} kind={tab} />}
    </Modal>
  );
}

/**
 * 딜 단계 편집. 딜 표의 단계 컬럼 메뉴와 같은 편집기에 순서 바꾸기를 더한다. 목록 전체를 바로 저장하고(낙관적), 쓰는 딜이
 * 있는 단계를 지우는 등 서버가 거절하면 되돌리고 이유를 보인다.
 */
function DealStageSettings() {
  const { options, isPending, isError } = useSalesDealOptions();
  const save = useSaveSalesDealOptions();

  if (isPending) {
    return <p className="py-6 text-center text-sm text-gray-400">불러오는 중</p>;
  }
  if (isError) {
    return (
      <Callout tone="error" className="mt-4">
        딜 단계를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.
      </Callout>
    );
  }
  return (
    <div className="flex flex-col gap-2 pt-3">
      {save.isError ? (
        <Callout tone="error">
          {serverErrorMessage(save.error) ?? '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
        </Callout>
      ) : null}
      <DealStageEditor
        options={options}
        reorderable
        onSave={(next) => {
          save.reset();
          save.mutate(next);
        }}
      />
    </div>
  );
}

function SalesOptionList({ kind }: { kind: SalesOptionKind }) {
  const { data: options, isPending, isError } = useSalesOptions(kind);
  const reorder = useReorderSalesOptions();

  if (isPending) {
    return <p className="py-6 text-center text-sm text-gray-400">불러오는 중</p>;
  }
  if (isError || !options) {
    return (
      <Callout tone="error" className="mt-4">
        옵션을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.
      </Callout>
    );
  }

  // 순서 변경 API 는 그 종류의 id 전부를 새 순서로 받는다. 이웃한 둘만 바꿔 보낸다.
  const move = (index: number, direction: -1 | 1) => {
    const ids = options.map((option) => option.id);
    const target = index + direction;
    const current = ids[index];
    const neighbour = ids[target];
    if (current === undefined || neighbour === undefined) return;
    ids[index] = neighbour;
    ids[target] = current;
    reorder.mutate({ kind, salesOptionIds: ids });
  };

  return (
    <div className="flex flex-col pt-2">
      {reorder.isError ? (
        <Callout tone="error" className="mt-2">
          {serverErrorMessage(reorder.error) ??
            '순서를 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
        </Callout>
      ) : null}
      {options.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">아직 옵션이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {options.map((option, index) => (
            <SalesOptionRow
              key={option.id}
              option={option}
              // 고정 첫 단계 바로 뒤 단계는 그 앞으로 갈 수 없다. 시작 전은 늘 맨 앞이다.
              canMoveUp={index > 0 && !options[index - 1]?.fixedFirst}
              canMoveDown={index < options.length - 1}
              moving={reorder.isPending}
              onMove={(direction) => move(index, direction)}
            />
          ))}
        </ul>
      )}
      <AddSalesOptionRow kind={kind} />
    </div>
  );
}

/** 맨 아래 추가 줄. 새 옵션은 그 종류의 맨 뒤에 붙는다(서버 규칙). */
function AddSalesOptionRow({ kind }: { kind: SalesOptionKind }) {
  const create = useCreateSalesOption();
  const [name, setName] = useState('');
  const label = `새 ${kindLabel(kind)} 이름`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate({ kind, name: trimmed }, { onSuccess: () => setName('') });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-1 border-t border-gray-200 pt-3">
      <div className="flex items-center gap-2">
        <Input
          aria-label={label}
          aria-invalid={create.isError}
          placeholder={`${label} (${SALES_OPTION_NAME_MAX_LENGTH}자까지)`}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (create.isError) create.reset();
          }}
          maxLength={SALES_OPTION_NAME_MAX_LENGTH}
          disabled={create.isPending}
          className="h-9 flex-1 px-3 text-sm"
        />
        <Button type="submit" size="sm" disabled={create.isPending || !name.trim()}>
          {create.isPending ? '추가 중' : '추가'}
        </Button>
      </div>
      {create.isError ? (
        <p role="alert" className="text-sm text-error">
          {serverErrorMessage(create.error) ?? '추가하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
        </p>
      ) : null}
    </form>
  );
}
