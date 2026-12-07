import { delay, http, HttpResponse, type HttpHandler } from 'msw';

/**
 * 세일즈 보드 메모 정리 AI(`POST /sales-note-api`, 어드민 서버리스 함수 `apps/admin/api/sales-note.ts`)의 목.
 *
 * 진짜 AI 대신 규칙 몇 개로 흉내 낸다. 입력줄 → 미리보기 → 확정 흐름을 보는 용도다.
 * - 쉼표·마침표 앞부분 중 `함`·`보냄`·`옴` 으로 끝나는 말을 기록으로, `다음주 X요일`·`N월 N일`·`내일`·`X요일` 이 든 말을 다음 액션으로 본다.
 * - 단계는 진짜 함수처럼 선택지(`stages`, value 는 단계 옵션 id)의 이름을 읽어 고른다. `회신`·`답장`·`응답` → 이름에 `응답`,
 *   `미팅`·`제안서` → `미팅`·`제안`, `보류`·`거절` → `보류`, `연락`·`메일`·`DM`·`통화` → `컨택` 이 든 선택지다. 보류가 아니면
 *   선택지 순서로 지금 단계보다 뒤일 때만 옮긴다. 맞는 이름이 없으면(운영자가 이름을 바꿨으면) 옮기지 않는다.
 */

interface Body {
  note: string;
  today: string;
  stages: { value: string; label: string }[];
  current: { stage: string };
}

/** 메모 낱말 → 고를 선택지 이름에 든 말. 위에서부터 먼저 맞는 것을 쓴다. */
const STAGE_RULES: { note: RegExp; label: RegExp; forwardOnly: boolean }[] = [
  { note: /(보류|거절|내년|미루)/, label: /보류/, forwardOnly: false },
  { note: /(미팅|제안서)/, label: /(미팅|제안)/, forwardOnly: true },
  { note: /(회신|답장|응답)/, label: /응답/, forwardOnly: true },
  { note: /(연락|메일|DM|통화)/, label: /컨택(?!\s*실패)/, forwardOnly: true },
];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function resolveDate(text: string, today: string): string | null {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay();
  const md = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (md) return `${today.slice(0, 4)}-${md[1]!.padStart(2, '0')}-${md[2]!.padStart(2, '0')}`;
  if (text.includes('내일')) return addDays(today, 1);
  const weekday = text.match(/(다음\s*주|이번\s*주)?\s*([일월화수목금토])요일/);
  if (weekday) {
    const target = WEEKDAYS.indexOf(weekday[2]!);
    if (weekday[1]?.startsWith('다음')) return addDays(today, 7 - day + target);
    return addDays(today, (target - day + 7) % 7 || 7);
  }
  return null;
}

export const salesNoteHandlers: HttpHandler[] = [
  http.post('*/sales-note-api', async ({ request }) => {
    const body = (await request.json()) as Body;
    await delay(700);
    const parts = body.note
      .split(/[,.]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    const future = parts.filter(
      (part) => resolveDate(part, body.today) || /(하기로|예정|할게|잡기로)/.test(part),
    );
    const done = parts.filter((part) => !future.includes(part));

    const rule = STAGE_RULES.find((item) => item.note.test(body.note));
    const choice = rule ? body.stages.find((item) => rule.label.test(item.label)) : undefined;
    const currentIndex = body.stages.findIndex((item) => item.value === body.current.stage);
    let stage: string | null = choice?.value ?? null;
    if (choice && rule?.forwardOnly && body.stages.indexOf(choice) <= currentIndex) stage = null;
    if (stage === body.current.stage) stage = null;

    const nextPart = future[0];
    return HttpResponse.json({
      activity:
        done.length > 0 ? { contactedDate: body.today, content: `${done.join(', ')}.` } : null,
      stage,
      nextAction: nextPart
        ? {
            date: resolveDate(nextPart, body.today),
            text:
              nextPart
                .replace(
                  /(다음\s*주|이번\s*주)?\s*[일월화수목금토]요일에?|\d{1,2}\s*월\s*\d{1,2}\s*일에?|내일/g,
                  '',
                )
                .replace(/(하기로 함|잡기로 함|하기로|잡기로|예정)/g, '')
                .trim() || nextPart,
          }
        : null,
      reason: `(목) "${parts.slice(0, 2).join(', ')}"`,
    });
  }),
];
