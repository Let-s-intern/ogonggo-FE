import Link from 'next/link';
import type { ReactNode } from 'react';
import type { UserCompanyStructureResponse } from '@ogonggo/api';
import { cn } from '@ogonggo/ui';
import { CompanyLogo } from '@/entities/job/ui/CompanyLogo';
import { formatDateDots } from '@/shared/lib/localDate';

const LEGAL =
  /\s*(주식회사|\(주\)|（주）|㈜|유한회사|\(유\)|Corporation|Corp\.?|Inc\.?|Co\.,? ?Ltd\.?|Ltd\.?)\s*/gi;
/** 법인 표기와 괄호 안 글자를 뺀 이름. 좁은 가지 끝에 적을 짧은 이름이다. */
const short = (name: string) =>
  name
    .replace(LEGAL, ' ')
    .replace(/\(.*?\)/g, '')
    .trim();
const compact = (name: string) => short(name).replace(/\s/g, '');

const ROW_PX = 58;
const CHIP_CLASS = 'rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700';

interface HubNode {
  key: string;
  label: string;
  href?: string;
  kind: 'parent' | 'affiliate' | 'subsidiary';
  side: 'left' | 'right' | 'top';
  x: number;
  y: number;
}

/** 계열회사 이름의 공통 앞부분으로 기업집단 이름을 어림한다(카카오엔터테인먼트·카카오게임즈 → 카카오). 절반 이상이 같아야 쓴다. */
function guessGroup(names: string[]): string {
  const list = names.map(compact).filter(Boolean);
  if (list.length < 2) {
    return '';
  }
  for (let length = 4; length >= 2; length -= 1) {
    const counts = new Map<string, number>();
    for (const name of list) {
      if (name.length > length) {
        counts.set(name.slice(0, length), (counts.get(name.slice(0, length)) ?? 0) + 1);
      }
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 2 && best[1] * 2 >= list.length) {
      return best[0];
    }
  }
  return '';
}

/** 가운데(50, centerY)에서 노드까지 부드러운 곡선. 옆 노드는 가로 S자, 위 노드는 세로 S자다. */
function branch(node: HubNode, centerY: number): string {
  if (node.side === 'top') {
    const middle = (centerY + node.y) / 2;
    return `M 50 ${centerY} C 50 ${middle}, ${node.x} ${middle}, ${node.x} ${node.y}`;
  }
  const middle = (50 + node.x) / 2;
  return `M 50 ${centerY} C ${middle} ${centerY}, ${middle} ${node.y}, ${node.x} ${node.y}`;
}

const LINE_CLASS = {
  parent: 'stroke-gray-800 [stroke-width:3]',
  subsidiary: 'stroke-blue-200 [stroke-width:2.5]',
  affiliate: 'stroke-gray-300 [stroke-width:2] [stroke-dasharray:6_6]',
} as const;

const NODE_CLASS = {
  parent: 'border-gray-900 bg-gray-900 px-3.5 text-white hover:bg-gray-700',
  subsidiary: 'border-blue-100 bg-white text-gray-800',
  affiliate: 'border-dashed border-gray-200 bg-gray-50 text-gray-600',
} as const;

const SIDE_CLASS = {
  top: '-translate-x-1/2 -translate-y-full',
  right: '-translate-y-1/2',
  left: '-translate-x-full -translate-y-1/2',
} as const;

function Block({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 border-t border-gray-200 pt-4 first:border-t-0 first:pt-0',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * 기업 구조. 기업관 프로토타입(`company-hall-prototype/app/components/OwnershipTree.tsx`)의 구성이다:
 * 가운데 이 회사, 위에 모회사, 오른쪽에 주요 자회사, 왼쪽에 계열회사를 가지로 잇는 그림과 그 옆의 요약(모회사,
 * 자회사 수와 국내·해외 비율, 같은 기업집단의 계열회사). 계열회사가 없으면 자회사를 양쪽에 나눈다.
 *
 * 프로토타입과 달리 자회사·계열회사 이름은 링크가 아니다 — 응답에 그 회사의 기업관 번호가 없다. 모회사만 번호가 있어 잇는다.
 */
export function CompanyStructure({
  companyName,
  logoUrl,
  structure,
}: {
  companyName: string;
  logoUrl?: string;
  structure: UserCompanyStructureResponse;
}) {
  const { subsidiaries, parents } = structure;
  const parentCrnos = new Set(parents.map((item) => item.crno).filter(Boolean));
  const subsidiaryNames = new Set(subsidiaries.map((item) => compact(item.name)));
  // 자회사이면서 계열회사인 곳은 자회사로만 그린다.
  const affiliates = structure.affiliates.filter(
    (item) =>
      !(item.crno && parentCrnos.has(item.crno)) && !subsidiaryNames.has(compact(item.name)),
  );
  const sorted = [...subsidiaries].sort(
    (a, b) => Number(b.main) - Number(a.main) || (b.assets ?? 0) - (a.assets ?? 0),
  );
  const domestic = subsidiaries.filter((item) => item.domestic).length;
  const group = guessGroup([
    ...structure.affiliates.map((item) => item.name),
    ...parents.map((item) => item.name),
    companyName,
  ]);

  const leftAffiliates = affiliates.slice(0, 5);
  const shownSubsidiaries = sorted.slice(0, leftAffiliates.length > 0 ? 5 : 10);
  const rightSubsidiaries =
    leftAffiliates.length > 0
      ? shownSubsidiaries
      : shownSubsidiaries.filter((_, index) => index % 2 === 0);
  const leftSubsidiaries =
    leftAffiliates.length > 0 ? [] : shownSubsidiaries.filter((_, index) => index % 2 === 1);

  // 높이는 노드 수에 맞춘다(px). 모회사가 있으면 위에 한 칸을 더 둔다. 좌표는 % 로 바꿔 쓴다.
  const rows = Math.max(
    rightSubsidiaries.length,
    leftSubsidiaries.length,
    leftAffiliates.length,
    1,
  );
  const top = parents.length > 0 ? 90 : 0;
  const height = top + Math.max(150, rows * ROW_PX + 30);
  const centerPx = top + (height - top) / 2;
  const pct = (px: number) => (px / height) * 100;
  const ys = (count: number) =>
    Array.from({ length: count }, (_, index) => pct(centerPx + (index - (count - 1) / 2) * ROW_PX));
  const centerY = pct(centerPx);

  const nodes: HubNode[] = [];
  parents.slice(0, 2).forEach((item, index, list) =>
    nodes.push({
      key: `parent-${item.companyId}`,
      label: short(item.name),
      href: `/companies/${item.companyId}`,
      kind: 'parent',
      side: 'top',
      x: list.length === 1 ? 50 : 36 + 28 * index,
      y: pct(44),
    }),
  );
  ys(rightSubsidiaries.length).forEach((y, index) =>
    nodes.push({
      key: `subsidiary-right-${index}`,
      label: short(rightSubsidiaries[index]!.name),
      kind: 'subsidiary',
      side: 'right',
      x: 70,
      y,
    }),
  );
  ys(leftSubsidiaries.length).forEach((y, index) =>
    nodes.push({
      key: `subsidiary-left-${index}`,
      label: short(leftSubsidiaries[index]!.name),
      kind: 'subsidiary',
      side: 'left',
      x: 30,
      y,
    }),
  );
  ys(leftAffiliates.length).forEach((y, index) =>
    nodes.push({
      key: `affiliate-${index}`,
      label: short(leftAffiliates[index]!.name),
      kind: 'affiliate',
      side: 'left',
      x: 30,
      y,
    }),
  );

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-7 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <div className="relative" style={{ height }}>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              {nodes.map((node) => (
                <path
                  key={node.key}
                  d={branch(node, centerY)}
                  fill="none"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className={LINE_CLASS[node.kind]}
                />
              ))}
            </svg>
            <div
              className="absolute left-1/2 z-10 flex max-w-36 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 rounded-xl bg-blue-500 px-4 py-3 text-center text-white shadow-lg"
              style={{ top: `${centerY}%` }}
            >
              <CompanyLogo
                companyName={companyName}
                logoUrl={logoUrl}
                className="size-10 rounded-full shadow-none"
              />
              <b className="text-sm leading-tight">{companyName}</b>
            </div>
            {nodes.map((node) => {
              const className = cn(
                'absolute z-10 max-w-24 truncate rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm sm:max-w-36',
                NODE_CLASS[node.kind],
                SIDE_CLASS[node.side],
              );
              const style = { left: `${node.x}%`, top: `${node.y}%` };
              const content = (
                <>
                  {node.kind === 'parent' ? (
                    <em className="mr-1.5 text-[11px] text-blue-200 not-italic">모회사</em>
                  ) : (
                    <span
                      className={cn(
                        'mr-1.5 inline-block size-1.5 rounded-full align-middle',
                        node.kind === 'subsidiary' ? 'bg-blue-400' : 'bg-gray-400',
                      )}
                    />
                  )}
                  {node.label}
                </>
              );
              return node.href ? (
                <Link
                  key={node.key}
                  href={node.href}
                  title={node.label}
                  className={className}
                  style={style}
                >
                  {content}
                </Link>
              ) : (
                <span key={node.key} title={node.label} className={className} style={style}>
                  {content}
                </span>
              );
            })}
          </div>
          <ul className="mt-1.5 flex justify-center gap-4 text-xs text-gray-500">
            {parents.length > 0 ? (
              <li className="flex items-center gap-1.5">
                <span className="w-4.5 border-t-[2.5px] border-gray-800" />
                모회사
              </li>
            ) : null}
            {subsidiaries.length > 0 ? (
              <li className="flex items-center gap-1.5">
                <span className="w-4.5 border-t-2 border-blue-200" />
                자회사
              </li>
            ) : null}
            {affiliates.length > 0 ? (
              <li className="flex items-center gap-1.5">
                <span className="w-4.5 border-t-2 border-dashed border-gray-300" />
                계열회사
              </li>
            ) : null}
          </ul>
        </div>

        <div className="flex flex-col gap-4">
          {parents.length > 0 ? (
            <Block>
              <p className="text-sm font-bold text-gray-900">모회사</p>
              <div className="flex flex-wrap gap-2">
                {parents.map((item) => (
                  <Link
                    key={item.companyId}
                    href={`/companies/${item.companyId}`}
                    className="rounded-full bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-700"
                  >
                    {short(item.name)}
                  </Link>
                ))}
              </div>
            </Block>
          ) : null}

          {subsidiaries.length > 0 ? (
            <Block>
              <p className="flex flex-wrap items-baseline gap-x-1 text-sm text-gray-700">
                <b className="text-3xl font-extrabold tracking-tight text-gray-900">
                  {subsidiaries.length}
                </b>
                곳<span className="w-full text-xs text-gray-500">자회사 (연결대상 종속기업)</span>
              </p>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-gray-100">
                <span className="bg-blue-500" style={{ flex: domestic || 0.0001 }} />
                <span
                  className="bg-blue-200"
                  style={{ flex: subsidiaries.length - domestic || 0.0001 }}
                />
              </div>
              <ul className="flex gap-4 text-xs text-gray-500">
                <li className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-blue-500" />
                  국내 <b className="text-gray-900">{domestic}</b>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-blue-200" />
                  해외 <b className="text-gray-900">{subsidiaries.length - domestic}</b>
                </li>
              </ul>
              {subsidiaries.length > shownSubsidiaries.length ? (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-blue-500">
                    자회사 전체 {subsidiaries.length}곳 보기
                  </summary>
                  <div className="mt-2.5 flex max-h-56 flex-wrap gap-2 overflow-y-auto">
                    {sorted.map((item, index) => (
                      <span key={`${item.name}-${index}`} className={CHIP_CLASS}>
                        {short(item.name)}
                      </span>
                    ))}
                  </div>
                </details>
              ) : null}
            </Block>
          ) : null}

          {affiliates.length > 0 ? (
            <div className="flex flex-col gap-2.5 rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4">
              <p className="text-sm font-bold text-gray-900">
                {group ? `${group} 기업집단` : '같은 기업집단'}
                <span className="font-normal text-gray-500"> 계열회사 {affiliates.length}곳</span>
              </p>
              <ul className="grid grid-cols-2 gap-2">
                {affiliates.slice(0, 8).map((item, index) => (
                  <li
                    key={`${item.name}-${index}`}
                    className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-xs font-semibold text-gray-800"
                  >
                    <span className="grid size-6 shrink-0 place-items-center rounded-full border border-gray-200 bg-white text-[11px] font-extrabold text-blue-500">
                      {short(item.name).slice(0, 1)}
                    </span>
                    <span className="truncate">{short(item.name)}</span>
                  </li>
                ))}
              </ul>
              {affiliates.length > 8 ? (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-blue-500">
                    계열회사 전체 {affiliates.length}곳 보기
                  </summary>
                  <div className="mt-2.5 flex max-h-56 flex-wrap gap-2 overflow-y-auto">
                    {affiliates.slice(8).map((item, index) => (
                      <span key={`${item.name}-${index}`} className={CHIP_CLASS}>
                        {short(item.name)}
                      </span>
                    ))}
                  </div>
                </details>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <p className="mt-4 text-xs leading-5 text-gray-400">
        출처: 금융위원회 기업기본정보(연결대상 종속기업, 계열회사)
        {structure.subsidiaryBaseDate
          ? ` · 자회사 ${formatDateDots(structure.subsidiaryBaseDate)} 기준`
          : ''}
        . 모회사는 계열회사와 기업관에 등록된 회사의 자회사 목록에서 찾은 것이라 빠질 수 있어요.
        기업집단 이름은 계열회사 이름의 공통 부분으로 추정했고, 계열회사 목록은 일부만 제공돼요.
        지분율은 제공되지 않아요.
      </p>
    </>
  );
}
