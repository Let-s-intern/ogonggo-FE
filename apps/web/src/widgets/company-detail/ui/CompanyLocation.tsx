import { Suspense } from 'react';
import { geocodeAddress, osmEmbedUrl } from '@/entities/company/api/geocode';
import { splitAddress } from '@/entities/company/model/address';
import { CopyAddressButton } from './CopyAddressButton';
import { MapFrame } from './MapFrame';

const PRECISION_NOTE = {
  building: '',
  road: '건물 위치를 못 찾아 도로 기준으로 표시했어요. ',
  district: '정확한 위치를 못 찾아 시·군·구 기준으로 표시했어요. ',
} as const;

/** 지도 칸의 크기. `sm` 이상에서는 옆 주소 카드와 같은 높이로 늘어난다. `MapFrame` 의 상자와 같은 값이다. */
const MAP_BOX_CLASS = 'h-64 rounded-xl sm:h-full sm:min-h-72';

const MAP_LINK_CLASS =
  'flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-bold transition hover:brightness-95';

/** 좌표를 찾아 지도를 그린다. 좌표 변환이 느릴 수 있어 `Suspense` 안에서 따로 기다린다. 출처 문구는 지도 안 왼쪽 위에 둔다. */
async function LocationMap({ address }: { address: string }) {
  const point = await geocodeAddress(address);
  if (!point) {
    return (
      <div
        className={`${MAP_BOX_CLASS} grid place-items-center bg-gray-50 p-6 text-center text-sm text-gray-500`}
      >
        주소로 지도 위치를 찾지 못했어요. 지도 앱 버튼으로 확인해 주세요.
      </div>
    );
  }
  return (
    <MapFrame
      src={osmEmbedUrl(point)}
      title={`${address} 지도`}
      note={`${PRECISION_NOTE[point.precision]}지도 © OpenStreetMap 기여자`}
    />
  );
}

/**
 * 기업 위치. 기업관 프로토타입(`company-hall-prototype/app/components/LocationSection.tsx`)의 구성이다:
 * 왼쪽에 OpenStreetMap 지도, 오른쪽에 주소(도로명 주소와 층·건물명을 나눠서)와 주소 복사, 네이버 지도·카카오맵 바로가기.
 * 지도 앱은 층·건물명이 붙으면 검색을 못 하는 경우가 있어 도로명 주소까지만 넘긴다.
 */
export function CompanyLocation({ address }: { address: string }) {
  const { full, main, detail } = splitAddress(address);
  const query = encodeURIComponent(main);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.7fr)_minmax(220px,1fr)] sm:gap-5">
      <div className="min-w-0">
        <Suspense fallback={<div className={`${MAP_BOX_CLASS} animate-pulse bg-gray-100`} />}>
          <LocationMap address={address} />
        </Suspense>
      </div>
      <div className="flex flex-col rounded-xl bg-gray-50 p-5">
        <p className="text-xs font-semibold text-gray-500">주소</p>
        <p className="mt-1.5 text-lg leading-snug font-bold break-keep text-gray-900">{main}</p>
        {detail ? <p className="mt-1 text-sm break-keep text-gray-600">{detail}</p> : null}
        <div className="mt-3.5 mb-5 border-b border-gray-200 pb-5">
          <CopyAddressButton
            address={full}
            className="rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-blue-500 hover:text-blue-500"
          />
        </div>
        <p className="text-xs font-semibold text-gray-500">지도 앱에서 위치 보기</p>
        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-1">
          <a
            href={`https://map.naver.com/p/search/${query}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${MAP_LINK_CLASS} bg-[#03c75a] text-white`}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 shrink-0">
              <rect width="20" height="20" rx="5" fill="#fff" />
              <path d="M5 4.5h3.6l3.1 4.6V4.5H15v11h-3.6L8.3 10.9v4.6H5z" fill="#03c75a" />
            </svg>
            네이버 지도
          </a>
          <a
            href={`https://map.kakao.com/link/search/${query}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${MAP_LINK_CLASS} bg-[#fee500] text-[#191919]`}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 shrink-0">
              <path
                d="M10 3.2c-4.4 0-8 2.8-8 6.3 0 2.2 1.5 4.2 3.7 5.3l-.8 3a.3.3 0 0 0 .5.3l3.5-2.3c.4 0 .7.1 1.1.1 4.4 0 8-2.8 8-6.4S14.4 3.2 10 3.2z"
                fill="#191919"
              />
            </svg>
            카카오맵
          </a>
        </div>
      </div>
    </div>
  );
}
