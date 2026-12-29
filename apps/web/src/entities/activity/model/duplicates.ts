import type { Activity } from './types';

type Comparable = Pick<
  Activity,
  'id' | 'kind' | 'title' | 'recruitStart' | 'recruitEnd' | 'applyUrl' | 'detailHtml'
>;

/** 본문이 이만큼 겹치면 같은 글로 본다. 같은 주최사의 다른 오디션 글이 0.73 까지 겹친다. */
const SAME_BODY = 0.85;
/** 신청 주소와 접수 기간이 같을 때, 제목이 이만큼 겹치면 같은 글로 본다. */
const SAME_TITLE = 0.6;
/** 본문을 견줄 가장 짧은 글자 수. */
const MIN_BODY_LENGTH = 200;

/** 이어진 `size` 글자 조각들. */
function pieces(text: string, size: number): Set<string> {
  return new Set(
    Array.from({ length: Math.max(0, text.length - size + 1) }, (_, index) =>
      text.slice(index, index + size),
    ),
  );
}

/** 짧은 쪽 조각 중 긴 쪽에도 있는 비율. */
function overlap(a: Set<string>, b: Set<string>): number {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const piece of small) {
    shared += large.has(piece) ? 1 : 0;
  }
  return small.size ? shared / small.size : 0;
}

const lettersOf = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function prepare(item: Comparable) {
  const body = lettersOf((item.detailHtml ?? '').replace(/<[^>]+>|&\w+;/g, ' '));
  return {
    item,
    title: lettersOf(item.title),
    titlePieces: pieces(lettersOf(item.title), 2),
    bodyPieces: body.length >= MIN_BODY_LENGTH ? pieces(body, 8) : new Set<string>(),
  };
}

function isSame(a: ReturnType<typeof prepare>, b: ReturnType<typeof prepare>): boolean {
  const sameStart = a.item.recruitStart === b.item.recruitStart;
  const sameEnd = a.item.recruitEnd === b.item.recruitEnd;
  if (a.item.kind !== b.item.kind || !(sameStart || sameEnd)) {
    return false;
  }
  return (
    a.title === b.title ||
    (sameEnd && overlap(a.bodyPieces, b.bodyPieces) >= SAME_BODY) ||
    (sameStart &&
      sameEnd &&
      Boolean(a.item.applyUrl) &&
      a.item.applyUrl === b.item.applyUrl &&
      overlap(a.titlePieces, b.titlePieces) >= SAME_TITLE)
  );
}

/**
 * 주최사와 주관사가 따로 올리거나 다시 올린 같은 모집 글을 찾는다. 가장 최근 글(큰 번호)을 남기고, 나머지의 번호를 남긴
 * 글의 번호에 잇는다.
 */
export function findDuplicates(items: readonly Comparable[]): Map<number, number> {
  const kept: ReturnType<typeof prepare>[] = [];
  const duplicates = new Map<number, number>();
  for (const candidate of items.map(prepare).sort((a, b) => b.item.id - a.item.id)) {
    const original = kept.find((other) => isSame(other, candidate));
    if (original) {
      duplicates.set(candidate.item.id, original.item.id);
    } else {
      kept.push(candidate);
    }
  }
  return duplicates;
}
