import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findActivity } from '@/entities/activity/api/activityRepository';
import { ActivityDetailPage } from '@/views/activity-detail';

type PageParams = { params: Promise<{ activityId: string }> };

/** 메타데이터와 본문이 같은 조회를 나눠 쓴다. */
const loadActivity = cache(async (activityId: string) => {
  const id = Number(activityId);
  return (Number.isSafeInteger(id) && id > 0 ? await findActivity(id) : null) ?? notFound();
});

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const activity = await loadActivity((await params).activityId);
  return {
    title: activity.title,
    description: `${activity.host} · ${activity.title}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: PageParams) {
  return <ActivityDetailPage activity={await loadActivity((await params).activityId)} />;
}
