import type { Metadata } from 'next';
import { CompanyActivityFormPage } from '@/widgets/company-activity-form';

export const metadata: Metadata = { title: '대외활동 · 공모전 수정' };

export default async function Page({ params }: { params: Promise<{ activityId: string }> }) {
  const { activityId } = await params;

  return <CompanyActivityFormPage activityId={Number(activityId)} />;
}
