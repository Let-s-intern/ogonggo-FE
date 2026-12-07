import { cn } from '@ogonggo/ui';

/**
 * 표 칸의 긴 글. 두 줄까지 보이고 줄임표로 자르며, 마우스를 올리면 전체가 보인다(`title`). 넓은 표(`DataTable` 의 `wide`)는
 * 내용 폭으로 늘어나므로 `className` 에 폭(`w-56` 같은)을 줘야 줄이 바뀐다.
 *
 * 없는 값은 `-` 다. 스펙은 빈 칸을 `undefined` 로 적지만 백엔드는 `null` 로 보낸다. 둘 다 없는 값이다.
 */
export function ClampText({
  text,
  className,
}: {
  text: string | null | undefined;
  className?: string;
}) {
  if (!text) return <span className={className}>-</span>;
  return (
    <span title={text} className={cn('line-clamp-2 break-words', className)}>
      {text}
    </span>
  );
}
