import type { Metadata } from 'next';
import { CompanyActivityFormPage } from '@/widgets/company-activity-form';

export const metadata: Metadata = { title: '대외활동 · 공모전 등록' };

export default function Page() {
  return <CompanyActivityFormPage />;
}
