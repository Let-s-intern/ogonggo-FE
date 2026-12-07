import { type ReactNode } from 'react';
import { Link } from 'react-router';
import { listHref } from '@/shared/lib/listReturn';

export interface PageHeaderProps {
  /** 없으면 제목 없이 `action` 만 오른쪽에 둔다. 탭 안에 들어간 화면처럼 탭이 제목을 대신할 때 쓴다. */
  title?: string;
  /** 상세 화면에서 목록으로 돌아가는 링크. `to` 와 `label` 을 함께 넘긴다. 목록이 마지막으로 본 페이지·필터로 간다. */
  backTo?: { to: string; label: string };
  /** 제목 오른쪽. 저장 버튼 등. */
  action?: ReactNode;
}

/** 모든 화면의 제목 줄. 여백과 글자 크기를 한 곳에서 잡는다. */
export function PageHeader({ title, backTo, action }: PageHeaderProps) {
  return (
    <div className="pb-6">
      {backTo ? (
        <Link
          to={listHref(backTo.to)}
          className="inline-block pb-2 text-sm text-gray-500 hover:text-gray-900"
        >
          ← {backTo.label}
        </Link>
      ) : null}
      <div className={`flex items-center gap-4 ${title ? 'justify-between' : 'justify-end'}`}>
        {title ? <h1 className="text-xl font-bold text-gray-900">{title}</h1> : null}
        {action}
      </div>
    </div>
  );
}
