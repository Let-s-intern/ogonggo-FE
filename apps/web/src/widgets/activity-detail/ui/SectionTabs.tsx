'use client';

import { useEffect, useState } from 'react';
import { cn } from '@ogonggo/ui';

/** 상세 본문의 섹션으로 내려가는 탭. 스크롤하면 위에 붙고, 지금 보고 있는 섹션이 파랗다. */
export function SectionTabs({ sections }: { sections: { id: string; title: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    // 화면 위쪽 띠(탭 바로 아래)에 걸린 섹션을 지금 보는 섹션으로 본다.
    const observer = new IntersectionObserver(
      (entries) => {
        const current = entries.find(({ isIntersecting }) => isIntersecting);
        if (current) {
          setActive(current.target.id);
        }
      },
      { rootMargin: '-80px 0px -75% 0px' },
    );
    for (const { id } of sections) {
      const element = document.getElementById(id);
      if (element) {
        observer.observe(element);
      }
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label="상세 섹션"
      className="sticky top-0 z-10 flex gap-6 overflow-x-auto border-b border-gray-200 bg-white whitespace-nowrap [scrollbar-width:none] md:gap-8 [&::-webkit-scrollbar]:hidden"
    >
      {sections.map(({ id, title }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={id === active ? 'location' : undefined}
          className={cn(
            'shrink-0 border-b-2 py-3 text-sm font-medium transition-colors md:text-base',
            id === active
              ? 'border-blue-500 text-blue-500'
              : 'border-transparent text-gray-700 hover:text-gray-900',
          )}
        >
          {title}
        </a>
      ))}
    </nav>
  );
}
