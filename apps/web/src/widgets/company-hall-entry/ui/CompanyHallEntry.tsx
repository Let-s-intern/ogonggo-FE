'use client';

import type { ReactNode } from 'react';
import { COMPANY_HALL_FLAG } from '@/entities/company/model/flag';
import { useFeatureFlag } from '@/shared/api/useFeatureFlag';

/**
 * 기업관으로 가는 메뉴 항목을 감싸는 자리. 플래그가 켜졌을 때만 자식을 그리고, 읽는 동안·읽지 못했을 때·플래그가
 * 없을 때는 아무것도 그리지 않는다(`useFeatureFlag`). 화면 자체는 서버에서 같은 플래그로 막는다(`requireCompanyHall`).
 */
export function CompanyHallEntry({ children }: { children: ReactNode }) {
  const enabled = useFeatureFlag(COMPANY_HALL_FLAG);
  return enabled ? children : null;
}
