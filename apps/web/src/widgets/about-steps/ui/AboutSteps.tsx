const STEPS = [
  {
    title: '스크랩하고',
    body: '마음에 드는 공고에서 북마크를 누르세요.',
    image: {
      src: '/about/step-scrap.webp',
      alt: '북마크를 누른 공고 카드',
      width: 849,
      height: 807,
    },
  },
  {
    title: '달력에서 보고',
    body: '회사마다 다른 마감일이 한 달력에 모여요.',
    image: {
      src: '/about/step-calendar.webp',
      alt: '마감일마다 회사 로고가 놓인 달력',
      width: 716,
      height: 280,
    },
  },
  {
    title: '마감 전에 지원하세요',
    body: '공고 화면에서 바로 지원하러 갈 수 있어요.',
    image: { src: '/about/step-apply.webp', alt: '공고 화면의 지원 버튼', width: 906, height: 168 },
  },
];

/** 쓰는 순서 세 단계. 그림은 모두 실제 화면의 일부다. */
export function AboutSteps() {
  return (
    <section className="bg-gray-50 px-5 py-24 sm:px-8 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-display-30 leading-tight font-bold tracking-tight break-keep text-gray-900 sm:text-display-48">
          이렇게 쓰면 돼요
        </h2>
        <ol className="mt-12 grid gap-6 sm:mt-16 lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex flex-col rounded-3xl bg-white p-6 sm:p-8">
              <span className="text-base font-bold text-blue-600">{index + 1}</span>
              <h3 className="mt-2 text-xl font-bold text-gray-900 sm:text-2xl">{step.title}</h3>
              <p className="mt-2 text-base leading-relaxed break-keep text-gray-600">{step.body}</p>
              <div className="mt-8 flex h-44 items-center justify-center">
                <img {...step.image} loading="lazy" className="max-h-full w-auto max-w-full" />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
