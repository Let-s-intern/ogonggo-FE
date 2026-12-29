import type { ReactNode } from 'react';
import { splitBody } from '@/entities/activity/model/bodySections';
import {
  displayName,
  formatDateRange,
  formatDuration,
  formatMonthDay,
  formatReward,
} from '@/entities/activity/model/format';
import { ANYONE, splitNames } from '@/entities/activity/model/select';
import { scheduleItems, type ScheduleItem } from '@/entities/activity/model/scheduleItems';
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

/** 본문에서 읽은 일정. 접수 기간과 활동 기간이 본문에 없을 때만 따로 받은 값을 앞에 더한다. */
function scheduleOf(activity: Activity, html: string | undefined): ScheduleItem[] {
  const { recruitStart, recruitEnd, activityStart, activityEnd } = activity;
  const items = html ? scheduleItems(html) : [];
  const recruitment = formatDateRange(recruitStart, recruitEnd);
  const end = recruitEnd && formatMonthDay(recruitEnd);
  const hasRecruitment = items.some(
    (item) => 'date' in item && (item.date === end || item.date.endsWith(` ${end}`)),
  );
  const duration = formatDuration(activity);
  return [
    ...((recruitStart || recruitEnd) && !hasRecruitment
      ? [{ date: recruitment, label: '접수 기간' }]
      : []),
    ...((activityStart || activityEnd) && !/활동\s*기간/.test(html ?? '')
      ? [
          {
            date: formatDateRange(activityStart, activityEnd),
            label: duration ? `활동 기간 (${duration})` : '활동 기간',
          },
        ]
      : []),
    ...items,
  ];
}

/**
 * 상세의 섹션들. 주최사가 쓴 본문을 소제목대로 나눠 넣고(`splitBody`), 본문에 없는 섹션은 따로 받은 모집 정보로 채운다.
 * 둘 다 없는 섹션은 탭까지 빠진다.
 */
export function activitySections(activity: Activity): ActivitySection[] {
  const contest = activity.kind === 'contest';
  const { applyMethod, applyUrl, homepageUrl, sourceUrl } = activity;
  const body = activity.detailHtml ? splitBody(activity.detailHtml) : {};
  const targets = splitNames(activity.target);
  const benefits = splitNames(activity.benefits).map(displayName);

  const schedule = scheduleOf(activity, body.schedule);
  const rewards: [string, string][] = [
    ...(activity.reward ? [['총상금', formatReward(activity.reward)] as [string, string]] : []),
    ...(benefits.length
      ? [[contest ? '시상 혜택' : '활동 혜택', benefits.join(', ')] as [string, string]]
      : []),
  ];

  // 본문이 이미 적은 접수 방법과 주소는 되풀이하지 않는다.
  const written = (body.apply ?? '').replaceAll('&amp;', '&');
  const isWritten = (url: string) => written.includes(url.replace(/\/$/, ''));
  const applyItems: ReactNode[] = [
    ...(applyMethod && !body.apply ? [`접수 방법: ${applyMethod}`] : []),
    ...(applyUrl && !isWritten(applyUrl) ? [<OutLink href={applyUrl}>접수 페이지</OutLink>] : []),
    ...(homepageUrl && homepageUrl !== applyUrl && !isWritten(homepageUrl)
      ? [<OutLink href={homepageUrl}>주최사 홈페이지</OutLink>]
      : []),
    ...(!applyUrl && !homepageUrl && !body.apply
      ? [<OutLink href={sourceUrl}>모집요강 원문</OutLink>]
      : []),
  ];

  const sections: (ActivitySection | false)[] = [
    {
      id: 'content',
      title: contest ? '공모 내용' : '활동 내용',
      content: (
        <div className="flex flex-col gap-4">
          {body.intro ? <ActivityDetailHtml html={body.intro} /> : null}
          {body.content ? (
            <ActivityDetailHtml html={body.content} />
          ) : (
            <p className="text-sm text-gray-700">
              자세한 내용은 <OutLink href={sourceUrl}>모집요강 원문</OutLink>에서 볼 수 있어요.
            </p>
          )}
        </div>
      ),
    },
    Boolean(body.eligibility || targets.length) && {
      id: 'eligibility',
      title: '지원 자격',
      content: body.eligibility ? (
        <ActivityDetailHtml html={body.eligibility} />
      ) : (
        <BulletList
          items={targets.includes(ANYONE) ? ['누구나 지원할 수 있어요'] : targets.map(displayName)}
        />
      ),
    },
    schedule.length > 0 && {
      id: 'schedule',
      title: contest ? '접수 일정' : '모집 일정',
      content: (
        <div className="flex flex-col gap-3 text-sm">
          {schedule.map((item, index) =>
            'html' in item ? (
              <ActivityDetailHtml key={index} html={item.html} />
            ) : (
              <div key={index} className="flex gap-4">
                <span className="w-28 shrink-0 font-semibold text-blue-600">{item.date}</span>
                <span className="min-w-0 text-gray-700">{item.label}</span>
              </div>
            ),
          )}
        </div>
      ),
    },
    Boolean(body.benefits || rewards.length) && {
      id: 'benefits',
      title: contest ? '시상 내역' : '활동 혜택',
      content: body.benefits ? (
        <ActivityDetailHtml html={body.benefits} />
      ) : (
        <BenefitTable rows={rewards} />
      ),
    },
    {
      id: 'apply',
      title: '지원 방법',
      content: (
        <div className="flex flex-col gap-4">
          {body.apply ? <ActivityDetailHtml html={body.apply} /> : null}
          {applyItems.length > 0 ? <BulletList items={applyItems} /> : null}
        </div>
      ),
    },
    Boolean(body.etc) && {
      id: 'etc',
      title: '기타 안내',
      content: <ActivityDetailHtml html={body.etc ?? ''} />,
    },
  ];
  return sections.filter((section) => section !== false);
}
