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

const PLAIN_LINK_CLASS =
  'flex h-8 items-center gap-1 rounded-md border border-gray-200 px-3 text-xs font-medium text-gray-700 transition-colors hover:border-gray-400';

const MAP_LINK_CLASS =
  'flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-bold transition hover:brightness-95';

const naverMapUrl = (query: string) => `https://map.naver.com/p/search/${query}`;
const kakaoMapUrl = (query: string) => `https://map.kakao.com/link/search/${query}`;

/**
 * 지도 없이 주소만 보이는 카드. 디자인 시안의 기업 위치 그대로다(본사 주소, 주소 복사, 네이버 지도, 카카오맵).
 * 좌표를 기다리는 동안과, 좌표를 못 찾았거나 좌표 변환이 실패했을 때 이 카드를 보인다 — 빈 지도 칸과 안내 문구를 두지 않는다.
 */
function AddressCard({ full, query }: { full: string; query: string }) {
  return (
    <div className="rounded-xl border border-gray-200 p-5 md:p-6">
      <p className="text-xs text-gray-500">본사 주소</p>
      <p className="mt-2 text-base font-semibold break-keep text-gray-900">{full}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <CopyAddressButton address={full} className={PLAIN_LINK_CLASS} />
        <a
          href={naverMapUrl(query)}
          target="_blank"
          rel="noopener noreferrer"
          className={PLAIN_LINK_CLASS}
        >
          네이버 지도
          <span aria-hidden="true" className="icon-[lucide--arrow-up-right] size-3.5" />
        </a>
        <a
          href={kakaoMapUrl(query)}
          target="_blank"
          rel="noopener noreferrer"
          className={PLAIN_LINK_CLASS}
        >
          카카오맵
          <span aria-hidden="true" className="icon-[lucide--arrow-up-right] size-3.5" />
        </a>
      </div>
    </div>
  );
}

/** 좌표를 찾았으면 왼쪽에 지도, 오른쪽에 주소 카드를 그린다. 못 찾았으면 시안의 주소 카드로 돌아간다. */
async function LocationWithMap({ address }: { address: string }) {
  const { full, main, detail } = splitAddress(address);
  const query = encodeURIComponent(main);
  const point = await geocodeAddress(address);
  if (!point) {
    return <AddressCard full={full} query={query} />;
  }
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.7fr)_minmax(220px,1fr)] sm:gap-5">
      {/* 지도는 sm 이상에서만 둔다. 모바일 폭에서는 임베드 지도가 칸의 일부만 채워 그려져, 시안처럼 주소 카드만 보인다. */}
      <div className="hidden min-w-0 sm:block">
        <MapFrame
          src={osmEmbedUrl(point)}
          title={`${address} 지도`}
          note={`${PRECISION_NOTE[point.precision]}지도 © OpenStreetMap 기여자`}
        />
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
            href={naverMapUrl(query)}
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
            href={kakaoMapUrl(query)}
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

/**
 * 기업 위치. 기업관 프로토타입(`company-hall-prototype/app/components/LocationSection.tsx`)의 구성이다:
 * 왼쪽에 OpenStreetMap 지도, 오른쪽에 주소(도로명 주소와 층·건물명을 나눠서)와 주소 복사, 네이버 지도·카카오맵 바로가기.
 * 지도 앱은 층·건물명이 붙으면 검색을 못 하는 경우가 있어 도로명 주소까지만 넘긴다.
 * 좌표 변환은 느리거나 실패할 수 있어 `Suspense` 안에서 기다리고, 그동안과 실패했을 때는 시안의 주소 카드를 보인다.
 */
export function CompanyLocation({ address }: { address: string }) {
  const { full, main } = splitAddress(address);
  return (
    <Suspense fallback={<AddressCard full={full} query={encodeURIComponent(main)} />}>
      <LocationWithMap address={address} />
    </Suspense>
  );
}
