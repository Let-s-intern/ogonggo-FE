import { useState, type FormEvent } from 'react';
import { Button, Callout, Input, Textarea } from '@ogonggo/ui';
import type { AdminSalesLeadActivityResponse } from '@ogonggo/api/src/admin';
import {
  useCreateSalesLeadActivity,
  useDeleteSalesLeadActivity,
  useReplaceSalesLeadActivity,
  type SalesLeadActivityInput,
} from '@/entities/sales-lead/api/useSalesLeads';
import { todayInSeoul } from '@/entities/sales-lead/model/labels';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/**
 * 컨택 기록(시안 ⑦ 오른쪽 `타임라인`). 서버는 기록마다 컨택일과 내용만 가진다 — 채널·작성자·원문은 아직 없다.
 * 서버가 컨택일 늦은 순으로 준다. 마지막 컨택일은 이 기록에서 서버가 다시 센다.
 */
export function ActivityTimeline({
  salesLeadId,
  activities,
}: {
  salesLeadId: number;
  activities: AdminSalesLeadActivityResponse[];
}) {
  const create = useCreateSalesLeadActivity(salesLeadId);
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-gray-900">컨택 기록</h3>
      <ActivityForm
        key={`new-${activities.length}`}
        initial={{ contactedDate: todayInSeoul(), content: '' }}
        submitLabel="기록 추가"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) => create.mutate(input)}
      />
      {activities.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">아직 컨택 기록이 없습니다.</p>
      ) : (
        <ol className="flex flex-col">
          {activities.map((activity) =>
            editingId === activity.id ? (
              <li key={activity.id} className="border-l-2 border-blue-200 py-2 pl-4">
                <EditActivity
                  salesLeadId={salesLeadId}
                  activity={activity}
                  onDone={() => setEditingId(null)}
                />
              </li>
            ) : (
              <ActivityItem
                key={activity.id}
                salesLeadId={salesLeadId}
                activity={activity}
                onEdit={() => setEditingId(activity.id)}
              />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

function ActivityItem({
  salesLeadId,
  activity,
  onEdit,
}: {
  salesLeadId: number;
  activity: AdminSalesLeadActivityResponse;
  onEdit: () => void;
}) {
  const remove = useDeleteSalesLeadActivity(salesLeadId);
  return (
    <li className="group border-l-2 border-gray-200 py-2 pl-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-gray-500">{activity.contactedDate}</span>
        <span className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button size="sm" variant="ghost" onClick={onEdit}>
            수정
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm('이 컨택 기록을 지울까요?')) remove.mutate(activity.id);
            }}
          >
            삭제
          </Button>
        </span>
      </div>
      <p className="pt-1 text-sm whitespace-pre-wrap text-gray-900">{activity.content}</p>
    </li>
  );
}

function EditActivity({
  salesLeadId,
  activity,
  onDone,
}: {
  salesLeadId: number;
  activity: AdminSalesLeadActivityResponse;
  onDone: () => void;
}) {
  const replace = useReplaceSalesLeadActivity(salesLeadId);
  return (
    <ActivityForm
      initial={{ contactedDate: activity.contactedDate, content: activity.content }}
      submitLabel="저장"
      pending={replace.isPending}
      error={replace.error}
      onCancel={onDone}
      onSubmit={(input) =>
        replace.mutate({ activityId: activity.id, ...input }, { onSuccess: onDone })
      }
    />
  );
}

/** 추가와 수정이 같은 칸을 쓴다. 서버 규칙대로 컨택일·내용 둘 다 필수다. */
function ActivityForm({
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  initial: SalesLeadActivityInput;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (input: SalesLeadActivityInput) => void;
  onCancel?: () => void;
}) {
  const [contactedDate, setContactedDate] = useState(initial.contactedDate);
  const [content, setContent] = useState(initial.content);
  const canSubmit = Boolean(contactedDate && content.trim()) && !pending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) onSubmit({ contactedDate, content: content.trim() });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-md bg-gray-50 p-3">
      <div className="flex gap-2">
        <Input
          type="date"
          aria-label="컨택일"
          value={contactedDate}
          onChange={(event) => setContactedDate(event.target.value)}
          className="h-9 w-40 text-sm"
        />
        <span className="flex-1" />
        {onCancel ? (
          <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
            취소
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={!canSubmit}>
          {pending ? '저장 중' : submitLabel}
        </Button>
      </div>
      <Textarea
        aria-label="컨택 내용"
        rows={2}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="한 일을 적어 주세요. 예: 통화함, 소개서 메일로 보냄"
      />
      {error ? (
        <Callout tone="error">{serverErrorMessage(error) ?? '기록을 저장하지 못했습니다.'}</Callout>
      ) : null}
    </form>
  );
}
