import { enumLabel, enumOptions } from '@ogonggo/api';

/**
 * 타임라인 메모 선택지·라벨. 문구는 백엔드 enum 의 `desc`(codegen 스냅숏)를 그대로 쓴다.
 * 추가는 기록·예정만 받고 상태변경 메모는 단계를 바꾸면 서버가 만든다. 채널은 enum 이 아니라 세일즈 옵션이라 화면이
 * 옵션 훅(`useSalesOptions('NOTE_CHANNEL')`)으로 고르고, 메모 응답의 채널은 이름을 함께 준다.
 */

/** 추가 폼에서 고를 수 있는 구분. 상태변경·딜 변경은 직접 만들 수 없다(서버 규칙). */
export const SALES_TIMELINE_NOTE_ADDABLE_TYPES = enumOptions('SalesTimelineNoteType').filter(
  (option) => option.value !== 'STAGE_CHANGE' && option.value !== 'DEAL_CHANGE',
);

/**
 * 딜 변경 메모의 구분(PRD `prd-sales-deal.md` 3장). 딜을 만들고 고치고 지우면 서버가 남기는 시스템 메모라 사람이 고치거나 지울
 * 수 없다. 백엔드 enum 에 아직 없어 손 값이다(목 `mocks/admin/salesTimeline.ts`). 코드젠 뒤 생성 enum 으로 바꾼다.
 */
export const DEAL_CHANGE_NOTE_TYPE = 'DEAL_CHANGE';

/** 생성 enum 밖의 값이라 글자로 받아 견준다. */
export const isDealChangeNote = (type: string) => type === DEAL_CHANGE_NOTE_TYPE;

export const salesTimelineNoteTypeLabel = (value: string) =>
  isDealChangeNote(value) ? '딜 변경' : enumLabel('SalesTimelineNoteType', value);

/**
 * 상태변경 메모의 `fromStage`·`toStage`. 바꿀 때의 단계 이름이 글자로 저장돼 있어 그대로 보인다 — 단계 이름을 나중에
 * 바꾸거나 지워도 옛 메모는 그때 이름이다. 비어 있으면 `-`.
 */
export function salesStageNameLabel(value: string | undefined): string {
  return value || '-';
}
