import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Callout, Input, Select, Textarea, cn } from '@ogonggo/ui';
import { useSaveSalesNote } from '@/entities/sales-lead/api/useSalesLeads';
import { salesLeadDisplayName } from '@/entities/sales-lead/model/labels';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { type SalesOption, salesOptionChoices } from '@/entities/sales-option/model/options';
import { requestSalesNote } from '@/shared/api/salesNote';
import type { BoardLead } from '@/entities/sales-board/model/board';

/** AI 정리 결과를 운영자가 고치는 초안. 체크를 끄면 그 부분은 저장하지 않는다. */
interface Draft {
  lead: BoardLead;
  note: string;
  activityOn: boolean;
  contactedDate: string;
  content: string;
  nextOn: boolean;
  nextDate: string;
  nextText: string;
  /** 리드 단계 바꾸기. AI 가 단계 변화를 뽑았을 때만 처음에 켜진다. 값은 단계 옵션 id 글자다. */
  stageOn: boolean;
  stageOptionId: string;
  reason: string;
  /** AI 를 못 써서 메모를 그대로 기록으로 둔 초안인가. */
  fallback: string | null;
}

const MAX_SUGGESTIONS = 6;
const squash = (value: string) => value.toLowerCase().replace(/\s/g, '');

/**
 * 세일즈 보드 맨 위 입력줄(시안 v13 ②③④). 한 일을 적고 Enter 하면 AI 가 기록·다음 액션으로 나눠 미리보기를 띄우고, 한 번
 * 더 Enter(확정)하면 저장한다. Esc 는 취소. `/` 로 어디서든 입력줄로 온다.
 *
 * 대상은 보드 카드라 리드와 고객사를 함께 고른다. AI 가 메모에서 리드 단계 변화를 뽑으면(예: "콜드메일 보냄" 이면 컨택)
 * 미리보기에 켜진 `단계 바꾸기` 줄이 뜨고, 확정하면 단계도 바꾼다(2026-12-17 사용자). AI 에는 단계 이름 목록과 그 리드의 지금
 * 단계 이름만 보낸다.
 *
 * 누구의 기록인지는 화면이 정한다 — AI 에 리드 목록을 보내지 않는다.
 * - `@` 를 치면 `회사 - 사람` 자동완성이 뜬다(②).
 * - `@` 없이 적으면 문장 속 회사명으로 찾는다. 그 회사 사람이 여럿이면 추측하지 않고 칩으로 묻는다(④, 숫자 키로 고름).
 *
 * AI 설정이 없거나 실패하면 메모를 그대로 오늘 기록으로 둔 초안을 띄워, 운영자가 다음 액션을 직접 고르게 한다.
 */
export function NoteBar({ leads, today }: { leads: BoardLead[]; today: string }) {
  const [text, setText] = useState('');
  const [target, setTarget] = useState<BoardLead | null>(null);
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [choices, setChoices] = useState<BoardLead[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const save = useSaveSalesNote();
  const stages = useSalesOptions('STAGE').data ?? [];

  // `/` 로 입력줄에 온다(다른 입력칸에 있을 때는 그 칸의 글자다).
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (event.key !== '/' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const suggestions = mention
    ? leads
        .filter((lead) => squash(salesLeadDisplayName(lead)).includes(squash(mention.query)))
        .slice(0, MAX_SUGGESTIONS)
    : [];

  const updateText = (value: string, caret: number) => {
    setText(value);
    setMessage(null);
    setChoices(null);
    const at = value.lastIndexOf('@', caret - 1);
    // `@` 뒤로 글자가 이어지는 동안 자동완성을 연다. 마침표·쉼표를 치면 닫는다.
    if (at >= 0 && !/[,.\n]/.test(value.slice(at + 1, caret))) {
      setMention({ start: at, query: value.slice(at + 1, caret) });
      setActiveIndex(0);
    } else {
      setMention(null);
    }
  };

  const pickMention = (lead: BoardLead) => {
    if (!mention) return;
    const end = mention.start + 1 + mention.query.length;
    setText(
      `${text.slice(0, mention.start)}${text.slice(end)}`.replace(/\s{2,}/g, ' ').trimStart(),
    );
    setTarget(lead);
    setMention(null);
    inputRef.current?.focus();
  };

  /** `@` 없이 적었을 때 문장 속 회사명으로 찾는다. 긴 회사명이 먼저 맞게 한다. */
  const findByCompany = (note: string): BoardLead[] => {
    const key = squash(note);
    const companies = [...new Set(leads.map((lead) => lead.companyName))]
      .filter((company) => squash(company).length >= 2 && key.includes(squash(company)))
      .sort((a, b) => b.length - a.length);
    const company = companies[0];
    if (!company) return [];
    const people = leads.filter((lead) => lead.companyName === company);
    const named = people.filter((lead) => lead.name && key.includes(squash(lead.name)));
    return named.length > 0 ? named : people;
  };

  const organize = async (lead: BoardLead, note: string) => {
    setChoices(null);
    setThinking(true);
    setMessage(null);
    const base = {
      lead,
      note,
      contactedDate: today,
      nextDate: lead.scheduledNote?.date ?? '',
      nextText: lead.scheduledNote?.content ?? '',
      stageOptionId: String(lead.stage.id),
    };
    try {
      const reply = await requestSalesNote({
        note,
        today,
        current: {
          nextActionDate: lead.scheduledNote?.date,
          nextAction: lead.scheduledNote?.content,
        },
        stages: stages.map((option) => option.name),
        currentStage: lead.stage.name,
      });
      const stage = stages.find((option) => option.name === reply.stage);
      setDraft({
        ...base,
        activityOn: reply.activity !== null,
        contactedDate: reply.activity?.contactedDate ?? today,
        content: reply.activity?.content ?? note,
        nextOn: reply.nextAction !== null,
        nextDate: reply.nextAction?.date ?? '',
        nextText: reply.nextAction?.text ?? '',
        stageOn: stage !== undefined,
        stageOptionId: stage ? String(stage.id) : base.stageOptionId,
        reason: reply.reason,
        fallback: null,
      });
    } catch (error) {
      setDraft({
        ...base,
        activityOn: true,
        content: note,
        nextOn: false,
        stageOn: false,
        reason: '',
        fallback: error instanceof Error ? error.message : 'AI 정리를 받지 못했습니다.',
      });
    } finally {
      setThinking(false);
    }
  };

  const submit = () => {
    const note = text.trim();
    if (!note || thinking) return;
    if (target) {
      void organize(target, note);
      return;
    }
    const found = findByCompany(note);
    if (found.length === 1) void organize(found[0]!, note);
    else if (found.length > 1) setChoices(found.slice(0, 9));
    else setMessage('누구와의 기록인지 모르겠어요. @ 를 치고 회사나 사람을 골라 주세요.');
  };

  const confirm = () => {
    if (!draft || save.isPending) return;
    save.mutate(
      {
        salesLeadId: draft.lead.id,
        activity:
          draft.activityOn && draft.content.trim()
            ? { contactedDate: draft.contactedDate, content: draft.content.trim() }
            : null,
        nextAction:
          draft.nextOn && draft.nextText.trim()
            ? { date: draft.nextDate || null, text: draft.nextText.trim() }
            : null,
        stageOptionId: stageChanged(draft) ? Number(draft.stageOptionId) : null,
      },
      {
        onSuccess: () => {
          setSaved(`${salesLeadDisplayName(draft.lead)} 기록을 저장했어요.`);
          setDraft(null);
          setText('');
          setTarget(null);
          window.setTimeout(() => setSaved(null), 3000);
          inputRef.current?.focus();
        },
      },
    );
  };

  const cancel = () => {
    setDraft(null);
    setChoices(null);
    save.reset();
    inputRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (mention && suggestions.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((index) => (index + step + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pickMention(suggestions[activeIndex]!);
        return;
      }
    }
    if (choices && /^[1-9]$/.test(event.key)) {
      const choice = choices[Number(event.key) - 1];
      if (choice) {
        event.preventDefault();
        void organize(choice, text.trim());
      }
      return;
    }
    if (event.key === 'Escape') {
      setMention(null);
      if (draft || choices) cancel();
      return;
    }
    if (event.key === 'Backspace' && !text && target) {
      setTarget(null);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (draft) confirm();
      else submit();
    }
  };

  return (
    <div className="relative mb-3">
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl border bg-white px-3 py-2 transition-colors',
          draft || thinking ? 'border-blue-300 ring-2 ring-blue-100' : 'border-gray-200',
        )}
      >
        <span aria-hidden className="text-blue-500">
          ✦
        </span>
        {target ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
            {salesLeadDisplayName(target)}
            <button
              type="button"
              aria-label="대상 지우기"
              className="text-blue-400 hover:text-blue-700"
              onClick={() => setTarget(null)}
            >
              ×
            </button>
          </span>
        ) : null}
        <input
          ref={inputRef}
          value={text}
          onChange={(event) => updateText(event.target.value, event.target.selectionStart ?? 0)}
          onKeyDown={onKeyDown}
          // 미리보기 중에도 입력줄에 초점을 둬 Enter(확정)·Esc(취소)가 그대로 먹게 한다. 글자만 못 바꾸게 막는다.
          readOnly={Boolean(draft) || thinking}
          placeholder={
            target
              ? '한 일을 적고 Enter — 예: 통화함, 소개서 보냄. 다음주 수요일 미팅'
              : '한 일을 적고 Enter — 예: @클래스101 김하늘 통화함, 소개서 보냄. 다음주 수요일 미팅'
          }
          aria-label="세일즈 메모 입력"
          className="h-8 min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none read-only:text-gray-500"
        />
        {thinking ? (
          <span className="shrink-0 text-xs text-blue-600">AI 정리 중…</span>
        ) : (
          <kbd className="shrink-0 rounded border border-b-2 border-gray-300 bg-gray-50 px-1.5 text-[11px] text-gray-500">
            /
          </kbd>
        )}
      </div>

      {mention && suggestions.length > 0 ? (
        <ul
          role="listbox"
          aria-label="리드 고르기"
          className="absolute top-full left-8 z-20 mt-1 w-80 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
        >
          {suggestions.map((lead, index) => (
            <li key={lead.id} role="option" aria-selected={index === activeIndex}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  pickMention(lead);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm',
                  index === activeIndex ? 'bg-blue-50' : 'hover:bg-gray-50',
                )}
              >
                <span className="truncate text-gray-900">{salesLeadDisplayName(lead)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {choices ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <span>누구와의 기록인가요? 고르기 전에는 아무것도 바뀌지 않아요.</span>
          {choices.map((lead, index) => (
            <button
              key={lead.id}
              type="button"
              onClick={() => void organize(lead, text.trim())}
              className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-xs font-semibold hover:bg-amber-100"
            >
              {salesLeadDisplayName(lead)} <span className="text-amber-500">{index + 1}</span>
            </button>
          ))}
          <button type="button" onClick={cancel} className="ml-auto text-xs underline">
            취소
          </button>
        </div>
      ) : null}

      {message ? <p className="mt-2 text-xs text-orange-700">{message}</p> : null}
      {saved ? <p className="mt-2 text-xs text-emerald-700">✓ {saved}</p> : null}

      {draft ? (
        <DraftPanel
          draft={draft}
          stages={stages}
          today={today}
          onChange={setDraft}
          onConfirm={confirm}
          onCancel={cancel}
          saving={save.isPending}
          error={save.error}
        />
      ) : null}
    </div>
  );
}

/** 단계 바꾸기를 켜고 지금 단계와 다른 단계를 골랐는지. */
const stageChanged = (draft: Draft) =>
  draft.stageOn && draft.stageOptionId !== String(draft.lead.stage.id);

function DraftPanel({
  draft,
  stages,
  today,
  onChange,
  onConfirm,
  onCancel,
  saving,
  error,
}: {
  draft: Draft;
  stages: SalesOption[];
  today: string;
  onChange: (draft: Draft) => void;
  onConfirm: () => void;
  onCancel: () => void;
  saving: boolean;
  error: Error | null;
}) {
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    onChange({ ...draft, [key]: value });
  const nothing = !draft.activityOn && !draft.nextOn && !stageChanged(draft);
  // 예정 메모는 날짜가 필수라(서버 규칙) 내용만 있고 날짜가 없으면 저장할 수 없다.
  const needsDate = draft.nextOn && draft.nextText.trim() !== '' && !draft.nextDate;

  return (
    <div
      className="mt-2 flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
          {draft.fallback ? '직접 정리' : 'AI 미리보기'}
        </span>
        <b className="text-gray-900">{salesLeadDisplayName(draft.lead)}</b>
        {draft.reason ? <span className="text-gray-500">근거: {draft.reason}</span> : null}
      </div>
      {draft.fallback ? (
        <p className="text-xs text-orange-700">
          {draft.fallback} 메모를 그대로 오늘 기록으로 두었어요. 다음 액션은 직접 골라 주세요.
        </p>
      ) : null}

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-2"
          checked={draft.activityOn}
          onChange={(event) => set('activityOn', event.target.checked)}
        />
        <span className="flex flex-1 flex-col gap-1.5">
          <span className="text-xs font-semibold text-gray-600">컨택 기록 1건 추가</span>
          <span className="flex gap-2">
            <Input
              type="date"
              aria-label="컨택일"
              value={draft.contactedDate}
              max={today}
              disabled={!draft.activityOn}
              onChange={(event) => set('contactedDate', event.target.value)}
              className="h-9 w-40 text-sm"
            />
            <Textarea
              aria-label="기록 내용"
              rows={2}
              value={draft.content}
              disabled={!draft.activityOn}
              onChange={(event) => set('content', event.target.value)}
              className="flex-1"
            />
          </span>
        </span>
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.nextOn}
          onChange={(event) => set('nextOn', event.target.checked)}
        />
        <span className="w-24 text-xs font-semibold text-gray-600">다음 일정 추가</span>
        <Input
          type="date"
          aria-label="다음 액션일"
          value={draft.nextDate}
          disabled={!draft.nextOn}
          onChange={(event) => set('nextDate', event.target.value)}
          className="h-9 w-40 text-sm"
        />
        <Input
          aria-label="다음 액션"
          value={draft.nextText}
          maxLength={100}
          disabled={!draft.nextOn}
          onChange={(event) => set('nextText', event.target.value)}
          placeholder="예: 비대면 미팅"
          className="h-9 flex-1 text-sm"
        />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.stageOn}
          onChange={(event) => set('stageOn', event.target.checked)}
        />
        <span className="w-24 text-xs font-semibold text-gray-600">단계 바꾸기</span>
        <Select
          aria-label="바꿀 단계"
          value={draft.stageOptionId}
          disabled={!draft.stageOn}
          onChange={(event) => set('stageOptionId', event.target.value)}
          options={salesOptionChoices(stages)}
          className="h-9 w-40 text-sm"
        />
        <span className="text-xs text-gray-500">지금 {draft.lead.stage.name}</span>
      </label>

      {needsDate ? (
        <Callout tone="warning">다음 일정은 날짜를 정해야 저장할 수 있어요.</Callout>
      ) : null}
      {error ? <Callout tone="error">{error.message || '저장하지 못했습니다.'}</Callout> : null}

      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-[11px] text-gray-500">원문: “{draft.note}”</span>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          취소 <span className="ml-1 text-gray-400">Esc</span>
        </Button>
        <Button size="sm" onClick={onConfirm} disabled={saving || nothing || needsDate}>
          {saving ? '저장 중' : '확정'} <span className="ml-1 opacity-70">↵</span>
        </Button>
      </div>
    </div>
  );
}
