import { fetchBanners } from '@/widgets/home-banner';
import { HomePopup } from './HomePopup';

/**
 * 채용공고 홈의 광고 팝업 자리(BE `HOME_POPUP_BANNER`, LC-3728). 어드민 `배너 세팅` 의 `채용공고 홈 팝업` 탭에서 건다.
 *
 * 노출 중인 팝업이 여럿이면 순서가 가장 앞인 하나만 띄운다. 없으면 아무것도 그리지 않는다. 띄울지는 브라우저 저장소를
 * 봐야 알아 `HomePopup` 이 정한다.
 */
export async function HomePopupSlot() {
  const [popup] = await fetchBanners('HOME_POPUP');
  if (!popup) {
    return null;
  }
  return <HomePopup popup={popup} />;
}
