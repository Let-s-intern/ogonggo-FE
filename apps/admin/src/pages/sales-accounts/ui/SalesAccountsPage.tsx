import { useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Button, Tabs } from '@ogonggo/ui';
import { SalesOptionSettingsModal } from '@/features/sales-option-settings';
import { PageHeader } from '@/widgets/page-header';

const TABS = [
  { value: 'companies', label: '비즈니스 회원' },
  { value: 'leads', label: '리드' },
  { value: 'customers', label: '고객사' },
] as const;

type SalesAccountsTab = (typeof TABS)[number]['value'];

const isTab = (value: string | null): value is SalesAccountsTab =>
  TABS.some((item) => item.value === value);

export interface SalesAccountsPageProps {
  /** 탭마다 그릴 목록 화면. 페이지끼리는 서로 가져오지 않으므로(FSD) 라우트가 세 화면을 넣어 준다. */
  panels: Record<SalesAccountsTab, ReactNode>;
}

/**
 * 비즈니스 회원, 리드, 고객사 목록을 한 페이지의 탭으로 모은다(PRD `prd-sales-editable-options.md`).
 *
 * 탭은 주소(`?tab=`)에 둬서 새로고침해도 남는다. 없거나 모르는 값이면 비즈니스 회원이다. 탭을 바꿀 때는 기록을
 * 하나 쌓아 뒤로가기가 앞 탭으로 돌아가게 한다. 새 주소에는 `tab` 만 남긴다. 세 화면이 `keyword`·`page` 처럼 같은
 * 이름의 파라미터를 써서, 남기면 앞 탭의 조건이 다음 탭에 그대로 걸린다.
 *
 * 리드와 고객사는 한 표라 두 탭의 상세가 모두 `?lead=<id>` 다. 고객사 상세가 따로 있던 때의 주소(`?customer=<id>`)는
 * `lead` 로 바꿔 기록을 바꿔 쓴다. 고객사는 리드 표로 옮기며 id 가 바뀌어, 옛 링크의 상세는 열리지 않을 수 있다.
 *
 * 머리의 `옵션 설정` 은 세일즈 옵션 설정 창(딜 단계·영업 단계·메모 채널 등)을 연다(2026-12-17 사용자, 세일즈 보드에서 옮김). 탭과
 * 상관없이 같은 창이고, 여닫음은 주소에 두지 않는다.
 */
export function SalesAccountsPage({ panels }: SalesAccountsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab: SalesAccountsTab = isTab(requested) ? requested : 'companies';
  const [isSettingOptions, setIsSettingOptions] = useState(false);

  const legacyCustomerId = searchParams.get('customer');
  if (legacyCustomerId !== null) {
    const next = new URLSearchParams(searchParams);
    next.delete('customer');
    next.set('lead', legacyCustomerId);
    return <Navigate to={{ search: `?${next}` }} replace />;
  }

  const changeTab = (next: SalesAccountsTab) => {
    // 고른 탭을 다시 눌러 주소를 새로 쓰면 그 탭의 필터와 열린 상세가 지워진다.
    if (next === tab) return;
    setSearchParams({ tab: next });
  };

  return (
    <>
      <PageHeader
        title="회원·리드·고객사"
        action={
          <Button variant="secondary" onClick={() => setIsSettingOptions(true)}>
            옵션 설정
          </Button>
        }
      />
      <Tabs
        items={TABS}
        value={tab}
        onValueChange={changeTab}
        aria-label="목록 종류"
        className="mb-4"
      />
      {panels[tab]}
      {isSettingOptions ? (
        <SalesOptionSettingsModal onClose={() => setIsSettingOptions(false)} />
      ) : null}
    </>
  );
}
