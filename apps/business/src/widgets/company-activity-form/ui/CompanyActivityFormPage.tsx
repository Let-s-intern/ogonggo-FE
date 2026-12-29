import { CompanyActivityForm } from './CompanyActivityForm';

export interface CompanyActivityFormPageProps {
  /** 있으면 수정, 없으면 새 글이다. */
  activityId?: number;
}

/** 대외활동·공모전 작성·수정 본문. 틀과 가드는 `app/mypage/company/layout.tsx` 가 그린다. */
export function CompanyActivityFormPage({ activityId }: CompanyActivityFormPageProps) {
  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-bold text-gray-950 md:text-3xl">
          대외활동 · 공모전 {activityId === undefined ? '등록' : '수정'}
        </h1>
        <p className="pt-2 text-sm text-gray-500">지원자에게 필요한 정보를 입력해 주세요.</p>
      </header>
      <CompanyActivityForm activityId={activityId} />
    </section>
  );
}
