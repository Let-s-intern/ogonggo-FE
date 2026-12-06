import { enumLabel, enumOptions } from '@ogonggo/api';

/**
 * 타임라인 메모 선택지·라벨. 문구는 백엔드 enum 의 `desc`(codegen 스냅숏)를 그대로 쓴다.
 * 추가는 기록·예정만 받고 상태변경 메모는 단계를 바꾸면 서버가 만든다.
 */
export const SALES_TIMELINE_NOTE_CHANNEL_OPTIONS = enumOptions('SalesTimelineNoteChannel');

/** 추가 폼에서 고를 수 있는 구분. 상태변경은 직접 만들 수 없다(서버 규칙). */
export const SALES_TIMELINE_NOTE_ADDABLE_TYPES = enumOptions('SalesTimelineNoteType').filter(
  (option) => option.value !== 'STAGE_CHANGE',
);

export const salesTimelineNoteTypeLabel = (value: string) =>
  enumLabel('SalesTimelineNoteType', value);
export const salesTimelineNoteChannelLabel = (value: string) =>
  enumLabel('SalesTimelineNoteChannel', value);

/**
 * 상태변경 메모의 `fromStage`·`toStage` 는 리드면 리드 단계, 고객사면 고객사 단계 이름이다. 두 enum 의 값이 겹치지
 * 않아서 어느 쪽에 있든 라벨을 찾는다. 둘 다 없으면 값 그대로 보인다.
 */
export function salesStageNameLabel(value: string | undefined): string {
  if (!value) return '-';
  const lead = enumLabel('SalesLeadStage', value);
  return lead !== value ? lead : enumLabel('CustomerStage', value);
}
