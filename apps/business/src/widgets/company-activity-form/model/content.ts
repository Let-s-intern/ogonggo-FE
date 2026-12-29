/**
 * 본문 칸은 평문인데 API 의 `content` 는 HTML 이다(`docs/activities-api-spec.md` 5장). 저장할 때 문단과 줄바꿈을 태그로
 * 옮기고, 수정하려고 열 때 되돌린다. 그러지 않으면 상세에서 줄바꿈이 사라진다.
 */
export function textToHtml(text: string): string {
  const escaped = text.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function htmlToText(html: string): string {
  const spaced = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])>/gi, '\n\n');
  const text = new DOMParser().parseFromString(spaced, 'text/html').body.textContent ?? '';
  return text.replace(/\n{3,}/g, '\n\n').trim();
}
