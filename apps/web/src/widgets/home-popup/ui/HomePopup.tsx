'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdvertisementExposureResponse } from '@ogonggo/api';
import { flushContentEvents } from '@/shared/analytics/contentEvents';
import { ImpressionTracker } from '@/shared/analytics/ImpressionTracker';
import { TrackedLink } from '@/shared/analytics/TrackedLink';
import { bannerLink, bannerTarget } from '@/widgets/home-banner';

/** 이 탭에서 팝업을 이미 띄웠는지. 탭을 닫으면 지워진다. */
const SHOWN_IN_TAB_KEY = 'ogonggo.homePopup.shown';
/** `하루 동안 보지 않기` 를 누른 때부터 24시간 뒤의 시각(ms). */
const HIDDEN_UNTIL_KEY = 'ogonggo.homePopup.hiddenUntil';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** 모바일 이미지(`mobileImageUrl`)를 쓰는 폭. 홈 가로 배너가 모바일 소재로 바뀌는 폭(md 768px 미만)과 같다. */
const MOBILE_MEDIA = '(max-width: 767px)';

/**
 * 저장소를 막아 둔 브라우저(사생활 보호 모드 등)에서는 읽기·쓰기가 예외를 던진다. 그때는 팝업을 띄우지 않는다 —
 * 기억할 수 없으면 홈에 올 때마다 다시 뜬다.
 */
function shouldShowPopup(): boolean {
  try {
    if (sessionStorage.getItem(SHOWN_IN_TAB_KEY)) return false;
    if (Number(localStorage.getItem(HIDDEN_UNTIL_KEY)) > Date.now()) return false;
    sessionStorage.setItem(SHOWN_IN_TAB_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function hideForOneDay() {
  try {
    localStorage.setItem(HIDDEN_UNTIL_KEY, String(Date.now() + ONE_DAY_MS));
  } catch {
    // 기억하지 못해도 이 탭에서는 다시 뜨지 않는다.
  }
}

/**
 * 채용공고 홈의 광고 팝업(LC-3728). 화면 가운데 세로(400×500) 소재 하나다. 좁은 화면에서는 `mobileImageUrl` 이 있으면
 * 그것을 쓴다.
 *
 * - 탭마다 한 번 뜬다. `하루 동안 보지 않기` 를 누르면 24시간 동안 어느 탭에서도 뜨지 않는다(지웠던 웹 기업 마이페이지의
 *   비즈 이동 팝업과 같은 방식).
 * - 닫기 버튼, Esc, 바깥 클릭으로 닫힌다.
 *
 * 노출·클릭은 홈 배너(`widgets/home-banner` 의 `BannerCarousel`)와 같이 센다. 노출은 `ImpressionTracker`, 클릭은
 * `TrackedLink` 로 `exposureId` 를 싣고 유입 경로는 `BANNER`, GTM·PostHog 이벤트는 `banner_click` 이다. 외부 주소는 새
 * 탭, 사이트 안 경로는 같은 탭이다(`bannerLink`).
 */
export function HomePopup({ popup }: { popup: AdvertisementExposureResponse }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { href, newTab } = bannerLink(popup.linkUrl);

  // 저장소는 브라우저에만 있어 첫 렌더 뒤에 본다.
  useEffect(() => {
    if (shouldShowPopup()) setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    // `<dialog>` 가 아닌 고정 층이다. 지웠던 비즈 이동 팝업과 같다(토스트를 가리지 않게).
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-gray-950/50 px-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={popup.name}
        data-banner-placement="HOME_POPUP"
        className="w-full max-w-[400px] overflow-hidden rounded-2xl bg-white"
      >
        {/* 광고 리포트의 노출·클릭(PRD 6.5). */}
        <ImpressionTracker
          contentEvent={{
            type: 'IMPRESSION',
            targetType: null,
            targetId: null,
            exposureId: popup.id,
            source: 'BANNER',
          }}
        >
          <TrackedLink
            href={href}
            adClick={{ exposureId: popup.id, source: 'BANNER', target: bannerTarget(href) }}
            onClick={() => {
              if (newTab) flushContentEvents();
              setOpen(false);
            }}
            target={newTab ? '_blank' : undefined}
            rel={newTab ? 'noopener noreferrer' : undefined}
            className="relative block aspect-[400/500] w-full bg-gray-50"
            events={[
              {
                event: 'banner_click',
                params: {
                  banner_id: popup.id,
                  banner_placement: 'HOME_POPUP',
                  banner_position: 1,
                  link_url: popup.linkUrl,
                },
              },
            ]}
          >
            <picture className="block h-full w-full">
              {popup.mobileImageUrl ? (
                <source media={MOBILE_MEDIA} srcSet={popup.mobileImageUrl} />
              ) : null}
              <img src={popup.imageUrl} alt={popup.name} className="h-full w-full object-cover" />
            </picture>
            {popup.adLabel ? (
              <span className="absolute top-3 right-3 rounded bg-gray-900/60 px-1.5 py-0.5 text-[11px] leading-none font-medium text-white">
                광고
              </span>
            ) : null}
          </TrackedLink>
        </ImpressionTracker>
        <div className="flex border-t border-gray-100 text-sm">
          <button
            type="button"
            onClick={() => {
              hideForOneDay();
              setOpen(false);
            }}
            className="flex-1 py-3.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700"
          >
            하루 동안 보지 않기
          </button>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setOpen(false)}
            className="flex-1 border-l border-gray-100 py-3.5 font-semibold text-gray-900 hover:bg-gray-50"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
