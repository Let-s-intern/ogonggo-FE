import { delay, http, HttpResponse, type HttpHandler } from 'msw';

/**
 * 리드 CSV 열 매핑 AI(`POST /csv-mapping-api`, 어드민 서버리스 함수 `api/csv-mapping.ts`)의 목.
 *
 * 진짜 AI 대신 규칙 몇 개로 흉내 낸다. 화면 흐름(처음 매핑·채팅 수정·바뀐 칸 강조)을 보는 용도다.
 * - 처음 매핑: 헤더가 칸 이름이나 흔한 영문 이름을 품으면 그 칸.
 * - 선택지 값: 값이 선택지 라벨을 품거나 라벨이 값을 품으면 그 선택지.
 * - 채팅 수정: `A는 B로`·`A → B`·`A를 B에` 꼴을 찾아 원본 열 A 를 칸 B 로(또는 선택지 값 A 를 선택지 B 로) 바꾼다.
 */

interface Target {
  key: string;
  options?: { value: string; label: string }[];
}

interface Body {
  headers: string[];
  targets: Target[];
  enumValues: Record<string, string[]>;
  current?: {
    columns: Record<string, string | null>;
    values: Record<string, Record<string, string | null>>;
  };
  instruction?: string;
}

const EN: Record<string, string> = {
  company: '회사명',
  name: '이름',
  title: '직함',
  email: '이메일',
  phone: '전화',
  contact: '추가 연락처',
  source: '첫 연락 수단',
  stage: '단계',
  status: '단계',
  note: '메모',
  memo: '메모',
  website: '웹사이트',
};

const squash = (value: string) => value.toLowerCase().replace(/\s/g, '');

function optionFor(target: Target, rawValue: string): string | null {
  const key = squash(rawValue);
  return (
    target.options?.find(
      (option) =>
        squash(option.label).includes(key) ||
        key.includes(squash(option.label)) ||
        squash(option.value) === key,
    )?.value ?? null
  );
}

export const csvMappingHandlers: HttpHandler[] = [
  http.post('*/csv-mapping-api', async ({ request }) => {
    const body = (await request.json()) as Body;
    await delay(600);
    const columns: Record<string, string | null> = { ...body.current?.columns };
    const values: Record<string, Record<string, string | null>> = {};
    for (const [field, map] of Object.entries(body.current?.values ?? {}))
      values[field] = { ...map };
    let note = '';

    if (!body.instruction) {
      // 실제 AI 처럼 이름 매칭 초안(`current`)을 두고, 비어 있는 열만 채운다.
      const used = new Set(
        Object.values(columns).filter((field): field is string => Boolean(field)),
      );
      for (const header of body.headers) {
        if (columns[header]) continue;
        const key = squash(header);
        const english = Object.entries(EN).find(([word]) => key.includes(word))?.[1];
        const field =
          body.targets.find((target) => key.includes(squash(target.key)))?.key ?? english ?? null;
        columns[header] = field && !used.has(field) ? field : null;
        if (field) used.add(field);
      }
      for (const target of body.targets) {
        if (!target.options) continue;
        values[target.key] = {};
        for (const rawValue of body.enumValues[target.key] ?? []) {
          values[target.key]![rawValue] = optionFor(target, rawValue);
        }
      }
      note = `(목) 헤더 ${body.headers.length}개 중 ${Object.values(columns).filter(Boolean).length}개를 짝지었어요.`;
    } else {
      const match = body.instruction.match(
        /['"]?(.+?)['"]?\s*(?:은|는|을|를|→|->)\s*['"]?(.+?)['"]?\s*(?:으로|로|에)?\s*(?:바꿔|넣어|해)?[.!]?$/,
      );
      const from = match?.[1]?.trim();
      const to = match?.[2]?.trim();
      const header = from ? body.headers.find((item) => squash(item) === squash(from)) : undefined;
      const target = to ? body.targets.find((item) => squash(item.key) === squash(to)) : undefined;
      if (header && (target || to === '가져오지않음')) {
        for (const [other, field] of Object.entries(columns)) {
          if (target && field === target.key) columns[other] = null;
        }
        columns[header] = target?.key ?? null;
        note = `(목) '${header}' 열을 ${target ? `'${target.key}' 칸으로` : '가져오지 않게'} 바꿨어요.`;
      } else if (from && to) {
        const enumTarget = body.targets.find(
          (item) => item.options && (body.enumValues[item.key] ?? []).includes(from),
        );
        const option = enumTarget?.options?.find(
          (item) => squash(item.label) === squash(to) || squash(item.value) === squash(to),
        );
        if (enumTarget && option) {
          values[enumTarget.key] = { ...values[enumTarget.key], [from]: option.value };
          note = `(목) ${enumTarget.key} 값 '${from}' 을 '${option.label}' 로 바꿨어요.`;
        }
      }
      note ||= "(목) 요청을 알아듣지 못했어요. '비고는 메모로' 처럼 적어 주세요.";
    }

    return HttpResponse.json({ columns, values, note });
  }),
];
