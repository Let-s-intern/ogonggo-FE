import { normalizeCompanyName } from '@/shared/lib/companyName';

/**
 * CSV 가져오기 미리보기의 중복 표시. 서버(LC-3707)와 같은 "같은 사람" 규칙으로 파일 행을 이미 있는 행과 앞 행에 맞춰 본다
 * (PRD 목표 9). 판단은 서버가 다시 하므로 이 결과는 안내다.
 *
 * - 이메일이 둘 다 있고 같으면(대소문자 무시) 같은 사람
 * - 아니면 정규화한 회사명과 이름(앞뒤 공백·대소문자 무시)이 둘 다 같으면 같은 사람. 이름이 비면 회사명만으로는 같다고 보지 않는다
 * - 파일 안에서 같은 사람인 행은 앞 행을 쓰고 뒤 행은 건너뛴다(정책과 상관없다)
 */

export interface PersonFields {
  companyName?: string | null;
  name?: string | null;
  email?: string | null;
}

/** 같은 사람을 찾는 열쇠 둘. 빈 열쇠는 맞춰 보지 않는다. */
function keysOf(person: PersonFields): { email: string; person: string } {
  const email = person.email?.trim().toLowerCase() ?? '';
  const name = person.name?.trim().toLowerCase() ?? '';
  const company = normalizeCompanyName(person.companyName ?? '');
  return { email, person: name && company ? `${company}\u0000${name}` : '' };
}

/** 행 하나의 중복 상태. `EXISTING` 은 이미 있는 행과 같은 사람, `IN_FILE` 은 파일 앞 행과 같은 사람이다. */
export type DuplicateMark = 'EXISTING' | 'IN_FILE' | null;

/**
 * 바꾼 행마다 중복 상태를 준다. `skip` 에 든 행(오류로 빼는 행)은 보지도, 앞 행으로 세지도 않는다. 파일 안 중복을 먼저
 * 본다 — 서버도 뒤 행은 정책과 상관없이 건너뛴다.
 */
export function duplicateMarks(
  fields: string[],
  rows: string[][],
  existing: readonly PersonFields[],
  skip: ReadonlySet<number>,
): DuplicateMark[] {
  const at = (row: string[], key: string) => {
    const index = fields.indexOf(key);
    return index < 0 ? '' : (row[index] ?? '');
  };
  const existingEmails = new Set<string>();
  const existingPeople = new Set<string>();
  for (const person of existing) {
    const keys = keysOf(person);
    if (keys.email) existingEmails.add(keys.email);
    if (keys.person) existingPeople.add(keys.person);
  }
  const fileEmails = new Set<string>();
  const filePeople = new Set<string>();
  return rows.map((row, index) => {
    if (skip.has(index)) return null;
    const keys = keysOf({
      companyName: at(row, '회사명'),
      name: at(row, '이름'),
      email: at(row, '이메일'),
    });
    const inFile =
      (keys.email && fileEmails.has(keys.email)) || (keys.person && filePeople.has(keys.person));
    if (keys.email) fileEmails.add(keys.email);
    if (keys.person) filePeople.add(keys.person);
    if (inFile) return 'IN_FILE';
    const exists =
      (keys.email && existingEmails.has(keys.email)) ||
      (keys.person && existingPeople.has(keys.person));
    return exists ? 'EXISTING' : null;
  });
}
