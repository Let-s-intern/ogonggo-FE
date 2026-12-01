import type { ScrollFunnelStep } from '../model/types';
import { formatCount } from '../model/format';

const LABELS: Record<ScrollFunnelStep['threshold'], string> = {
  0: '공고를 연 사람',
  25: '25%까지',
  50: '50%까지',
  75: '75%까지',
  100: '끝까지',
};

const WIDTH = 700;
const STEP_HEIGHT = 38;
const STEP_GAP = 3;
/** 위에서 둘째 칸까지는 흰 글자, 그 아래는 칸이 좁아 흰 바탕 위에 짙은 글자로 적는다. */
const LABEL_PLATE_FROM = 2;

/**
 * 스크롤 깊이 깔때기(시안 02). 칸마다 위 폭이 그 단계까지 내린 사람 비율이고 아래 폭은 다음 단계 비율이다. 마지막 칸은
 * 위 폭의 절반으로 좁힌다. 오른쪽에 같은 숫자를 글로도 적어 PDF 와 복사에서 읽힌다. 평균 스크롤과 체류는 그 아래에 둔다.
 */
export function ScrollFunnel({
  steps,
  avgScrollPercent,
  avgDuration,
}: {
  steps: ScrollFunnelStep[];
  avgScrollPercent: string;
  avgDuration: string;
}) {
  const opened = steps[0]?.visitors ?? 0;
  const rates = steps.map((step) => (opened > 0 ? step.visitors / opened : 0));
  const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;
  const text = (index: number) =>
    `${LABELS[steps[index]!.threshold]}  ${formatCount(steps[index]!.visitors)}명 (${percent(rates[index]!)})`;
  const height = steps.length * STEP_HEIGHT + (steps.length - 1) * STEP_GAP;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`광고 구좌 스크롤 깔때기. ${steps.map((_, index) => text(index)).join(', ')}`}
        className="block h-auto min-w-0 flex-[1_1_480px]"
      >
        {steps.map((step, index) => {
          const y = index * (STEP_HEIGHT + STEP_GAP);
          const top = WIDTH * rates[index]!;
          const bottom = index < steps.length - 1 ? WIDTH * rates[index + 1]! : top / 2;
          const points = [
            [(WIDTH - top) / 2, y],
            [(WIDTH + top) / 2, y],
            [(WIDTH + bottom) / 2, y + STEP_HEIGHT],
            [(WIDTH - bottom) / 2, y + STEP_HEIGHT],
          ]
            .map(([px, py]) => `${px!.toFixed(2)},${py}`)
            .join(' ');
          const plate = index >= LABEL_PLATE_FROM;
          const plateWidth = index === steps.length - 1 ? 164 : 176;
          return (
            <g key={step.threshold}>
              <polygon points={points} fill="#2670d0" />
              {plate ? (
                <rect
                  x={(WIDTH - plateWidth) / 2}
                  y={y + 8}
                  width={plateWidth}
                  height={22}
                  rx={6}
                  fill="#fff"
                />
              ) : null}
              <text
                x={WIDTH / 2}
                y={y + 24}
                fontSize={14}
                textAnchor="middle"
                fill={plate ? '#111827' : '#fff'}
              >
                {text(index)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="min-w-0 flex-[1_1_240px] text-sm tabular-nums md:max-w-[300px]">
        <ol>
          {steps.map((step, index) => (
            <li key={step.threshold} className="flex justify-between gap-4 py-[7px]">
              <span className="whitespace-nowrap">{LABELS[step.threshold]}</span>
              <span className="font-bold whitespace-nowrap">
                {formatCount(step.visitors)}명 ({percent(rates[index]!)})
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 border-t border-gray-200 pt-2.5 text-xs leading-relaxed text-gray-500">
          평균 스크롤 깊이 {avgScrollPercent} · 평균 체류 {avgDuration}
        </p>
      </div>
    </div>
  );
}
