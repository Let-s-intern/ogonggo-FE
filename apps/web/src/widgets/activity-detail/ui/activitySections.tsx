import type { ReactNode } from 'react';
import {
  displayName,
  formatDateRange,
  formatDuration,
  formatReward,
} from '@/entities/activity/model/format';
import { ANYONE, splitNames } from '@/entities/activity/model/select';
import type { Activity } from '@/entities/activity/model/types';
import { ActivityDetailHtml } from './ActivityDetailHtml';

export interface ActivitySection {
  id: string;
  title: string;
  content: ReactNode;
}

function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-500 underline underline-offset-2 hover:text-blue-600"
    >
      {children}
    </a>
  );
}

function BulletList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc pl-4 text-sm leading-relaxed text-gray-700">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function BenefitTable({ rows }: { rows: [string, string][] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200">
      <table className="w-full table-fixed text-left text-sm text-gray-700">
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th className="w-1/3 px-4 py-3 font-medium">구분</th>
            <th className="px-4 py-3 font-medium">내용</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <td className="px-4 py-3">{label}</td>
              <td className="px-4 py-3">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 상세의 섹션들. 본문은 주최사가 쓴 글 한 덩어리라 나누지 않고 첫 섹션에 그대로 두고, 나머지는 따로 받은 모집
 * 정보로 만든다. 값이 없는 섹션은 탭까지 빠진다.
 */
export function activitySections(activity: Activity): ActivitySection[] {
  const contest = activity.kind === 'contest';
  const { applyMethod, applyUrl, homepageUrl, sourceUrl, thumbnailUrl, title } = activity;
  const hasBodyImage = Boolean(activity.detailHtml && /<img\b/i.test(activity.detailHtml));
  const targets = splitNames(activity.target);
  const benefits = splitNames(activity.benefits).map(displayName);
  const duration = formatDuration(activity);

  const schedule: [string, string][] = [];
  if (activity.recruitStart || activity.recruitEnd) {
    schedule.push([formatDateRange(activity.recruitStart, activity.recruitEnd), '접수 기간']);
  }
  if (activity.activityStart || activity.activityEnd) {
    schedule.push([
      formatDateRange(activity.activityStart, activity.activityEnd),
      duration ? `활동 기간(${duration})` : '활동 기간',
    ]);
  }

  const rewards: [string, string][] = [
    ...(activity.reward ? [['총상금', formatReward(activity.reward)] as [string, string]] : []),
    ...(benefits.length
      ? [[contest ? '시상 혜택' : '활동 혜택', benefits.join(', ')] as [string, string]]
      : []),
  ];

  const sections: (ActivitySection | false)[] = [
    {
      id: 'content',
      title: contest ? '공모 내용' : '활동 내용',
      content: (
        <div className="flex flex-col gap-4">
          {thumbnailUrl && !hasBodyImage ? (
            <img
              src={thumbnailUrl}
              alt={title}
              className="w-full rounded-lg border border-gray-100 object-contain"
            />
          ) : null}
          {activity.detailHtml ? (
            <ActivityDetailHtml html={activity.detailHtml} />
          ) : (
            <p className="text-sm text-gray-700">
              자세한 내용은 <OutLink href={sourceUrl}>모집요강 원문</OutLink>에서 볼 수 있어요.
            </p>
          )}
        </div>
      ),
    },
    targets.length > 0 && {
      id: 'eligibility',
      title: '지원 자격',
      content: (
        <BulletList
          items={targets.includes(ANYONE) ? ['누구나 지원할 수 있어요'] : targets.map(displayName)}
        />
      ),
    },
    schedule.length > 0 && {
      id: 'schedule',
      title: contest ? '접수 일정' : '모집 일정',
      content: (
        <dl className="flex flex-col gap-3 text-sm">
          {schedule.map(([date, label]) => (
            <div key={label} className="flex gap-4">
              <dt className="w-28 shrink-0 font-semibold text-blue-600">{date}</dt>
              <dd className="text-gray-700">{label}</dd>
            </div>
          ))}
        </dl>
      ),
    },
    rewards.length > 0 && {
      id: 'benefits',
      title: contest ? '시상 내역' : '활동 혜택',
      content: <BenefitTable rows={rewards} />,
    },
    {
      id: 'apply',
      title: '지원 방법',
      content: (
        <BulletList
          items={[
            ...(applyMethod ? [`접수 방법: ${applyMethod}`] : []),
            ...(applyUrl ? [<OutLink href={applyUrl}>접수 페이지</OutLink>] : []),
            ...(homepageUrl && homepageUrl !== applyUrl
              ? [<OutLink href={homepageUrl}>주최사 홈페이지</OutLink>]
              : []),
            ...(!applyUrl && !homepageUrl
              ? [<OutLink href={sourceUrl}>모집요강 원문</OutLink>]
              : []),
          ]}
        />
      ),
    },
  ];
  return sections.filter((section) => section !== false);
}
