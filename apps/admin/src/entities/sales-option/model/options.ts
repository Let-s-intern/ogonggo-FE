import type {
  AdminSalesOptionResponse,
  AdminSalesOptionResponseKind,
} from '@ogonggo/api/src/admin';

/**
 * 세일즈 옵션(단계·첫 연락 수단·카테고리·메모 채널·추가 연락수단). 운영자가 이름과 순서를 바꾸고 지울 수 있는 서버 목록이라, 화면은 enum 대신
 * 이 목록으로 선택지와 라벨을 만든다. React 를 쓰지 않는 순수 함수만 두어 노드에서 바로 돌려 볼 수 있다.
 */
export type SalesOption = AdminSalesOptionResponse;
export type SalesOptionKind = AdminSalesOptionResponseKind;

/** 한 종류의 옵션을 서버 순서(`sortOrder`)대로. 원래 배열은 건드리지 않는다. */
export function salesOptionsOfKind(
  options: readonly SalesOption[],
  kind: SalesOptionKind,
): SalesOption[] {
  return options.filter((option) => option.kind === kind).sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * id 의 옵션 이름. 값이 없거나, 지운 옵션이거나, 목록에 없는 id 면 `-` 다. 빈 칸은 안 그려진 것과 구분되지 않는다.
 * 옵션 id 는 종류를 가리지 않고 하나뿐이라 어느 종류의 목록을 넘겨도 된다.
 */
export function salesOptionName(
  options: readonly SalesOption[],
  id: number | null | undefined,
): string {
  if (id === null || id === undefined) return '-';
  return options.find((option) => option.id === id)?.name ?? '-';
}

/** 선택 칸의 선택지. 선택 칸 값은 문자열이라 id 를 글자로 바꾼다. 넘긴 순서를 그대로 쓴다. */
export function salesOptionChoices(options: readonly SalesOption[]) {
  return options.map((option) => ({ value: String(option.id), label: option.name }));
}

/** 고정 첫 단계(시작 전). 새 행의 기본 단계다. 목록을 아직 못 읽었으면 없다. */
export function fixedFirstStage(stages: readonly SalesOption[]): SalesOption | undefined {
  return stages.find((stage) => stage.fixedFirst);
}
