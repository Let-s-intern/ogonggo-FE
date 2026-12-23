'use client';

import { useSearchParams } from 'next/navigation';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn, Toggle } from '@ogonggo/ui';
import { nextTabIndex } from '../lib/tabKeyboard';
import {
  TAB_PARAM,
  defaultTab,
  orderedTabs,
  resolveTab,
  tabParamFor,
  type JobDetailTab,
} from '../lib/tabOrder';
import { useOriginalFirst } from '../model/useOriginalFirst';

export type { JobDetailTab };

export interface JobDetailTabsProps {
  /**
   * 고른 탭을 주소의 `?tab=` 과 맞출지. 상세 페이지는 맞추고, 공고 달력·스크랩 화면의 모달은
   * 모달 아래 화면의 주소를 건드리면 안 되므로 상태로만 둔다.
   */
  syncUrl?: boolean;
  /** `공고 분석` 탭 내용. `원문 우선보기` 가 꺼져 있으면(기본) 처음 열리는 탭이다. */
  analysis: ReactNode;
  /** `공고 원문` 탭 내용. `원문 우선보기` 를 켜면 처음 열리는 탭이다. */
  original: ReactNode;
  /**
   * `기업 정보` 탭 내용. 기업관에 있는 회사의 공고에만 넘긴다. 넘기지 않으면(기본) 탭 줄에 그 탭이 없고 두 탭뿐이던
   * 때와 똑같다.
   */
  company?: ReactNode;
}

interface TabViewProps {
  tab: JobDetailTab;
  onSelect: (tab: JobDetailTab) => void;
  originalFirst: boolean;
  onOriginalFirstChange: (value: boolean) => void;
  analysis: ReactNode;
  original: ReactNode;
  company?: ReactNode;
}

type TabContents = Pick<TabViewProps, 'analysis' | 'original' | 'company'>;

/**
 * 채용공고 상세 왼쪽 열의 `공고 분석` / `공고 원문` 탭(`docs/asset/v12 채용공고 상세/상세 기본.webp`).
 * 고른 탭의 내용만 그린다 — 두 탭은 같은 본문을 다르게 보여 줘서 둘 다 그리면 글이 두 번 나온다.
 *
 * `원문 우선보기` 스위치(2026-12-01 PRD F5, 서비스 의견 ID25 "원문을 먼저 보고 분석은 나중에")가 탭 줄에 붙는다.
 * 켜면 탭 순서가 `공고 원문 · 공고 분석` 으로 바뀌고 원문이 먼저 열린다. 값은 이 브라우저에 남는다(`useOriginalFirst`).
 * 꺼짐이 기본이고 그때는 이 기능 전과 똑같다. 순서·기본 탭·주소 규칙은 `lib/tabOrder.ts` 에 있다.
 *
 * 페이지 배치(`syncUrl`)는 주소의 `?tab=original`·`?tab=analysis` 가 스위치보다 우선한다. 서버 렌더도 주소를
 * 읽으므로 `?tab=` 이 있으면 처음부터 그 탭이다. 없으면 스위치 값을 따르는데, 서버는 그 값을 몰라 분석으로 그리고
 * 하이드레이션 직후 원문으로 바꾼다.
 *
 * `company` 를 받으면 세 번째 탭 `기업 정보` 가 맨 뒤에 붙는다(주소는 `?tab=company`). 스위치는 앞의 두 탭 순서만 바꾸고
 * 기업 정보가 기본 탭이 되는 일은 없다. 받지 않은 공고에서 `?tab=company` 로 들어오면 기본 탭이 열린다.
 */
export function JobDetailTabs({ syncUrl = false, ...contents }: JobDetailTabsProps) {
  return syncUrl ? <UrlTabs {...contents} /> : <StateTabs {...contents} />;
}

/**
 * 탭이 주소의 `?tab=` 를 따른다. 바꿀 때 `history.pushState` 로 주소만 더한다 — 라우터로 옮기면 서버
 * 렌더를 한 번 더 거쳐 탭이 늦게 넘어간다. `pushState` 는 Next 라우터와 이어져 있어(`useSearchParams`
 * 가 따라 바뀐다) 뒤로 가기를 눌러도 이전 탭으로 돌아온다. 다른 쿼리(`utm_*` 등)는 그대로 둔다.
 *
 * 그 사용자의 기본 탭으로 갈 때는 `?tab=` 를 지운다(`tabParamFor`). 스위치를 바꿀 때는 `?tab=` 를 지워 새 기본 탭
 * (= 새 순서의 첫 탭)이 보이게 하고, 이것은 탭 이동이 아니라 설정 변경이라 기록을 쌓지 않도록 `replaceState` 로 한다.
 */
function UrlTabs(contents: TabContents) {
  const searchParams = useSearchParams();
  const [originalFirst, setOriginalFirst] = useOriginalFirst();
  const tab = resolveTab(
    searchParams.get(TAB_PARAM),
    originalFirst,
    contents.company !== undefined,
  );

  const handleSelect = (next: JobDetailTab) => {
    if (next === tab) {
      return;
    }
    const url = new URL(window.location.href);
    const param = tabParamFor(next, originalFirst);
    if (param) {
      url.searchParams.set(TAB_PARAM, param);
    } else {
      url.searchParams.delete(TAB_PARAM);
    }
    window.history.pushState(null, '', url);
  };

  const handleOriginalFirstChange = (value: boolean) => {
    setOriginalFirst(value);
    const url = new URL(window.location.href);
    if (url.searchParams.has(TAB_PARAM)) {
      url.searchParams.delete(TAB_PARAM);
      window.history.replaceState(null, '', url);
    }
  };

  return (
    <TabView
      tab={tab}
      onSelect={handleSelect}
      originalFirst={originalFirst}
      onOriginalFirstChange={handleOriginalFirstChange}
      {...contents}
    />
  );
}

/**
 * 모달용. 고른 탭이 없으면(`null`) 스위치 값에 따른 기본 탭이다 — 그래서 모달이 열린 뒤 저장값을 읽어도, 스위치를
 * 바꿔도 첫 탭이 따라온다. 사용자가 탭을 누른 뒤에는 그 탭에 머문다. 스위치를 바꾸면 다시 기본 탭으로 돌린다.
 */
function StateTabs(contents: TabContents) {
  const [originalFirst, setOriginalFirst] = useOriginalFirst();
  const [picked, setPicked] = useState<JobDetailTab | null>(null);
  const tab = picked ?? defaultTab(originalFirst);

  const handleOriginalFirstChange = (value: boolean) => {
    setOriginalFirst(value);
    setPicked(null);
  };

  return (
    <TabView
      tab={tab}
      onSelect={setPicked}
      originalFirst={originalFirst}
      onOriginalFirstChange={handleOriginalFirstChange}
      {...contents}
    />
  );
}

/** 시안 v3 의 보조 문구. 스위치가 무엇을 하는지와 값이 남는다는 것을 함께 알린다. */
const ORIGINAL_FIRST_HINT = '켜두면 다음 방문에도 유지돼요 · 꺼두면 평소처럼 분석이 먼저 보여요';

/**
 * 모바일은 탭들이 폭을 똑같이 나눠(둘이면 반씩, `기업 정보` 가 있으면 셋이 삼분의 일씩) 글자가 가운데에 오고, 데스크톱은 왼쪽에 붙어 나란히 선다. 탭 줄 아래
 * 가는 선은 전체 폭이고, 고른 탭의 파란 밑줄이 그 선 위에 겹친다.
 *
 * `원문 우선보기` 스위치는 데스크톱이면 탭 줄 오른쪽 끝(시안 v3), 모바일이면 탭이 폭을 다 써서 자리가 없으므로 탭 줄
 * 아래 보조 문구 줄 오른쪽에 둔다(PRD Q5). 스위치는 `tablist` 밖에 둔다 — 탭 목록 안에는 탭만 있어야 한다.
 * 가는 선은 탭 목록이 아니라 그것을 감싼 줄에 두어 스위치 아래까지 이어지게 하고, 탭 목록을 줄 바닥에 붙여(`items-end`)
 * 파란 밑줄이 여전히 그 선 위에 겹치게 한다.
 *
 * 키보드는 탭 패턴을 따른다. 고른 탭만 Tab 순서에 들고, 왼쪽·오른쪽 화살표와 Home·End 로 옮기면 클릭과
 * 같이 `onSelect` 로 탭이 바뀌고 포커스가 따라간다. 화살표 방향은 화면에 보이는 순서(스위치 값에 따라 바뀜) 기준이다.
 */
function TabView({
  tab,
  onSelect,
  originalFirst,
  onOriginalFirstChange,
  analysis,
  original,
  company,
}: TabViewProps) {
  const id = useId();
  const tabId = (value: JobDetailTab) => `${id}-tab-${value}`;
  const panelId = `${id}-panel`;
  const tabItems = orderedTabs(originalFirst, company !== undefined);
  const selectedIndex = tabItems.findIndex((item) => item.value === tab);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = nextTabIndex(event, selectedIndex, tabItems.length);
    const item = next === null ? undefined : tabItems[next];
    if (!item) {
      return;
    }
    event.preventDefault();
    onSelect(item.value);
    document.getElementById(tabId(item.value))?.focus();
  };

  const originalFirstToggle = (
    <Toggle
      checked={originalFirst}
      onChange={onOriginalFirstChange}
      label="원문 우선보기"
      labelPosition="start"
    />
  );

  return (
    <div>
      <div className="flex items-end border-b border-gray-100">
        <div role="tablist" aria-label="공고 내용" className="flex flex-1 md:gap-6">
          {tabItems.map((item) => {
            const selected = item.value === tab;
            return (
              <button
                key={item.value}
                id={tabId(item.value)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => onSelect(item.value)}
                onKeyDown={handleKeyDown}
                className={cn(
                  '-mb-px flex-1 border-b-2 pb-3 text-center text-sm transition-colors md:flex-none md:px-0.5 md:text-base',
                  selected
                    ? 'border-blue-500 font-semibold text-blue-500'
                    : 'border-transparent font-medium text-gray-400 hover:text-gray-600',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="hidden shrink-0 pb-2.5 md:block">{originalFirstToggle}</div>
      </div>
      <div className="flex items-center justify-between gap-3 pt-3">
        <p className="min-w-0 text-xs break-keep text-gray-400">{ORIGINAL_FIRST_HINT}</p>
        <div className="shrink-0 md:hidden">{originalFirstToggle}</div>
      </div>
      <div id={panelId} role="tabpanel" aria-labelledby={tabId(tab)} className="pt-4 md:pt-7">
        {tab === 'company' ? company : tab === 'original' ? original : analysis}
      </div>
    </div>
  );
}
