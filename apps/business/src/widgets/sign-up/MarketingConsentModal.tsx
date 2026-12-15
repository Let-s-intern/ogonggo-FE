'use client';

import { Button, Modal } from '@ogonggo/ui';

/**
 * 기업 회원 가입의 `[선택]` 마케팅 수신 동의 문서. 표 모양은 일반 회원 가입의 `LetsCareerMarketingModal`
 * (`apps/web/src/features/sign-up/ui/LetsCareerTermsModals.tsx`) 을 따르고, 문구는 PRD
 * `prd-company-signup-marketing-consent.md` Push 3 의 초안이다. 항목은 기업 가입이 실제로 받는 칸에 맞췄다.
 */

const CELL = 'border border-gray-200 p-2 align-top break-keep';
const HEAD = 'border border-gray-200 px-2 py-1 text-start font-semibold';

export interface MarketingConsentModalProps {
  open: boolean;
  onClose: () => void;
}

export function MarketingConsentModal({ open, onClose }: MarketingConsentModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="마케팅 수신 동의"
      showCloseButton={false}
      className="w-[min(48rem,calc(100vw-2rem))]"
    >
      <div className="flex flex-col gap-4 text-sm text-gray-700">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr>
              <th className={HEAD}>목적</th>
              <th className={HEAD}>항목</th>
              <th className={HEAD}>보유기간</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={CELL}>
                오늘의 공고 채용 서비스·광고 상품 안내, 이벤트 등 광고성 정보 제공 (이메일, SMS,
                카카오톡 등)
              </td>
              <td className={CELL}>담당자 이름, 업무용 이메일, 연락처, 마케팅 수신 동의 여부</td>
              <td className={CELL}>회원 탈퇴 후 30일 또는 동의 철회 시까지</td>
            </tr>
          </tbody>
        </table>
        <p>동의하지 않아도 가입할 수 있습니다.</p>
      </div>
      <div className="flex justify-center pt-6">
        <Button type="button" size="sm" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Modal>
  );
}
