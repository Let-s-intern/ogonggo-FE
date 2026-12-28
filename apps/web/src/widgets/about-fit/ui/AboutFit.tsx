'use client';

import { useRef, useState } from 'react';
import { MOTION_OK, ScrollTrigger, gsap, useGSAP } from '@/shared/lib/gsap';

/** 실제 공고 상세(`job-detail` 의 `QualificationChecklist`)와 같은 자리, 같은 문구다. 내용은 특정 회사 공고가 아닌 예시다. */
const REQUIRED = [
  'SNS 채널을 직접 운영해 본 분',
  '콘텐츠 기획 의도를 글로 설명할 수 있는 분',
  '3개월 이상 근무할 수 있는 분',
];
const PREFERRED = ['콘텐츠 성과를 숫자로 분석해 본 분', '영상 편집 툴을 다뤄 본 분'];

/** 쓰는 순서. 지금 단계만 진하게 보이고 오른쪽 화면에서도 그 자리에 테두리가 생긴다. */
const STEPS = [
  {
    title: '공고를 열면 공고 분석이 먼저 보여요',
    detail: '긴 원문을 업무, 자격 요건, 전형으로 정리해 뒀어요.',
  },
  {
    title: '내가 맞는 자격 요건을 체크해요',
    detail: '필수와 우대를 몇 개 채웠는지 바로 세어 줘요.',
  },
  {
    title: '이력서에 담을 경험을 확인해요',
    detail: '이 공고에 어떤 경험을 쓰면 좋을지 알려 줘요.',
  },
];
const HIGHLIGHT = 'ring-3 ring-blue-500';

/**
 * 공고 상세의 자격 요건 체크를 직접 해 보는 화면. 영상이 말한 마감 이야기를 되풀이하지 않고, 지원해도 될지 망설이는 순간을
 * 다룬다. 어디에 있는 기능인지 보이도록 공고 상세 페이지 모양 안에 둔다.
 *
 * 화면에 도착하면 필수가 하나씩 저절로 체크되고, 위로 돌아가면 비워진다. 직접 누르면 저절로 체크되던 것은 멈춘다. 움직임을
 * 줄이는 설정이면 눌러야만 바뀐다.
 */
export function AboutFit() {
  const root = useRef<HTMLElement>(null);
  const auto = useRef<gsap.core.Timeline | null>(null);
  const [checked, setChecked] = useState<string[]>([]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from('[data-card]', {
          y: 160,
          ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top 90%', end: 'top top', scrub: 0.4 },
        });
        ScrollTrigger.create({
          trigger: root.current,
          start: 'top 10%',
          onEnter: () => {
            const timeline = gsap.timeline({ delay: 1.6 });
            REQUIRED.forEach((_, index) => {
              timeline.call(() => setChecked(REQUIRED.slice(0, index + 1)), [], index * 0.45);
            });
            auto.current = timeline;
          },
          onLeaveBack: () => {
            auto.current?.kill();
            setChecked([]);
          },
        });
      });
      return () => media.revert();
    },
    { scope: root },
  );

  const toggle = (item: string) => {
    auto.current?.kill();
    setChecked((items) =>
      items.includes(item) ? items.filter((one) => one !== item) : [...items, item],
    );
  };

  const requiredCount = REQUIRED.filter((item) => checked.includes(item)).length;
  const preferredCount = PREFERRED.filter((item) => checked.includes(item)).length;
  const fits = requiredCount === REQUIRED.length;
  const step = fits ? 2 : checked.length > 0 ? 1 : 0;

  return (
    <section ref={root} data-hold="3.4" data-scrub="0.8" className="overflow-clip bg-gray-50">
      <div className="mx-auto grid max-w-6xl content-center items-center gap-4 px-5 py-16 sm:px-8 motion-safe:min-h-svh motion-safe:py-5 lg:grid-cols-[5fr_6fr] lg:gap-16">
        <div className="pr-12 lg:pr-0">
          <p className="text-base font-bold text-blue-600 sm:text-lg">채용공고 상세 페이지</p>
          <h2 className="mt-1 text-display-24 leading-tight font-bold tracking-tight break-keep text-gray-900 sm:text-display-48 lg:mt-3">
            나도 지원할 수 <br className="hidden lg:block" />
            있을까?
          </h2>
          <ol className="mt-3 grid lg:mt-8 lg:gap-6">
            {STEPS.map((item, index) => (
              <li
                key={item.title}
                aria-current={index === step ? 'step' : undefined}
                /* 좁은 화면에는 지금 단계만 보인다. 한 칸에 겹쳐 두어 바뀔 때 아래가 밀리지 않는다. */
                className={`col-start-1 row-start-1 flex gap-3 transition-opacity duration-300 motion-reduce:transition-none lg:row-start-auto lg:gap-4 ${index === step ? '' : 'opacity-0 lg:opacity-45'}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white lg:h-9 lg:w-9 lg:text-base">
                  {index + 1}
                </span>
                <div>
                  <p className="text-base font-bold break-keep text-gray-900 sm:text-xl">
                    {item.title}
                  </p>
                  <p className="mt-1 hidden text-base break-keep text-gray-700 lg:block">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div
          data-card
          className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_-20px_rgba(30,60,160,0.3)]"
        >
          <div className="flex h-11 items-center gap-5 border-b border-gray-200 px-4 text-sm text-gray-600 sm:px-7">
            <img src="/icon.svg" alt="" width={36} height={36} className="h-9 w-9" />
            <span className="flex h-full items-center border-b-2 border-gray-900 font-bold text-gray-900">
              채용공고
            </span>
            <span>교육 · 부트캠프</span>
            <span className="hidden sm:inline">사이드 · 스터디</span>
          </div>

          <div className="px-4 pt-3 pb-4 sm:px-7 sm:pt-5 sm:pb-6">
            <p className="text-sm text-gray-600">예시 공고</p>
            <p className="text-lg font-bold text-gray-900 sm:text-xl">콘텐츠 마케터 인턴</p>

            <div className="mt-2 flex gap-2 border-b border-gray-200 text-base sm:mt-3">
              <span
                className={`rounded-t-[6px] border-b-2 border-blue-600 px-2 py-1.5 font-bold text-blue-600 transition-shadow duration-300 ${step === 0 ? `rounded-b-[6px] ${HIGHLIGHT}` : ''}`}
              >
                공고 분석
              </span>
              <span className="px-2 py-1.5 text-gray-600">공고 원문</span>
            </div>

            <div
              className={`-mx-2 mt-2 rounded-[10px] p-2 transition-shadow duration-300 sm:mt-3 ${step === 1 ? HIGHLIGHT : ''}`}
            >
              <p className="text-base font-bold text-gray-900">자격 요건</p>
              <p
                role="status"
                className="mt-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-base font-bold text-blue-700 tabular-nums"
              >
                필수 {requiredCount}/{REQUIRED.length} · 우대 {preferredCount}/{PREFERRED.length}{' '}
                충족
              </p>
              {[
                { title: '자격 요건', items: REQUIRED },
                { title: '우대 사항', items: PREFERRED },
              ].map((group) => (
                <fieldset key={group.title} className="mt-1.5">
                  <legend className="text-sm text-gray-600">
                    {group.title} · {group.items.length}개
                  </legend>
                  {group.items.map((item) => (
                    <label
                      key={item}
                      className="relative flex min-h-9 cursor-pointer items-center gap-3 text-base break-keep text-gray-900"
                    >
                      <input
                        type="checkbox"
                        checked={checked.includes(item)}
                        onChange={() => toggle(item)}
                        className="peer sr-only"
                      />
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border-2 border-gray-400 text-white transition-colors peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600">
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          className={`h-4 w-4 transition-transform duration-300 ease-out motion-reduce:transition-none ${checked.includes(item) ? 'scale-100' : 'scale-0'}`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M4 12.5l5.5 5.5L20 7" />
                        </svg>
                      </span>
                      {item}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>

            <div
              className={`-mx-2 mt-1 rounded-[10px] p-2 transition duration-300 motion-reduce:transition-none ${fits ? `bg-blue-50 ${HIGHLIGHT}` : ''}`}
            >
              <p className="text-base font-bold text-gray-900">이력서에 담을 경험</p>
              <p className="text-base break-keep text-gray-900">
                동아리 SNS 계정을 직접 운영한 경험
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
