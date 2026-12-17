import { useQueryClient } from '@tanstack/react-query';
import { HttpError } from '@ogonggo/api';
import {
  createAdvertisementContractProduct,
  getAdvertisementContract,
} from '@ogonggo/api/src/admin';
import { quickTargetsOf } from '@/entities/advertisement-contract/api/useContractTargets';
import { advertisementErrorMessage } from '@/shared/api/advertisementErrors';
import { adminWrite } from '@/shared/api/adminClient';
import { unwrapData } from '@/shared/api/unwrapData';
import type { ContractLink } from '@/widgets/ad-posting-form';

/** `YYYY-MM-DD` 전날. 노출 끝이 자정(00:00)이면 그 전날까지 게시한 것이다. */
function previousDay(date: string): string {
  const time = Date.parse(`${date}T00:00:00Z`) - 24 * 60 * 60 * 1000;
  return new Date(time).toISOString().slice(0, 10);
}

/** 노출 기간(KST `YYYY-MM-DDTHH:mm:ss`)을 계약 상품 게시 기간(`YYYY-MM-DD`)으로 바꾼다. 상시면 `null`. */
function postingPeriodOf(link: ContractLink): { startDate: string; endDate: string } | null {
  if (!link.startAt || !link.endAt) return null;
  const startDate = link.startAt.slice(0, 10);
  const endDay = link.endAt.slice(0, 10);
  const endDate = link.endAt.slice(11, 16) === '00:00' ? previousDay(endDay) : endDay;
  return { startDate, endDate: endDate < startDate ? startDate : endDate };
}

/**
 * 광고 공고 세팅에서 노출에 연결 계약을 고르고 저장했을 때, 계약 쪽도 맞춘다(이슈 #842). 계약 상세의 `상품 추가`
 * (`pages/ad-contract-detail/model/useAttachProduct.ts`)와 같은 API 를 부른다.
 *
 * 1. 계약에 이 자리 상품이 노출 기간과 겹치게 없으면 노출 기간으로 계약 상품을 넣는다. 그래야 계약 상세의 걸린 노출과 리포트에
 *    나온다. 노출이 상시면 게시 기간을 정할 수 없어 넣지 않는다.
 * 2. 띄울 공고를 계약의 광고할 공고로 연결한다. 그래야 리포트의 `공고 전체` 가 채워진다. 이미 있으면(409) 그대로 둔다.
 *
 * 실패한 단계는 문구로 모아 돌려준다. 노출은 이미 저장됐으므로 되돌리지 않는다.
 */
export function useLinkContract() {
  const queryClient = useQueryClient();

  return async (link: ContractLink): Promise<string[]> => {
    const problems: string[] = [];
    try {
      const contract = await unwrapData(getAdvertisementContract(link.contractId));
      if (!contract) return ['계약을 불러오지 못했어요.'];

      const period = postingPeriodOf(link);
      const hasProduct = contract.products.some(
        (row) =>
          row.productId === link.productId &&
          (!period ||
            !row.startDate ||
            !row.endDate ||
            (row.startDate <= period.endDate && row.endDate >= period.startDate)),
      );
      if (!hasProduct) {
        if (period) {
          try {
            await unwrapData(
              createAdvertisementContractProduct(link.contractId, {
                productId: link.productId,
                ...period,
              }),
            );
          } catch (failure) {
            problems.push(
              `계약에 상품을 넣지 못했어요(${advertisementErrorMessage(failure, '알 수 없는 이유')}).`,
            );
          }
        } else {
          problems.push('노출 기간이 상시라 계약 상품의 게시 기간을 정할 수 없어 넣지 않았어요.');
        }
      }

      const listed = quickTargetsOf(contract).some(
        (target) =>
          target.targetType === link.target.targetType && target.targetId === link.target.targetId,
      );
      if (!listed) {
        try {
          await adminWrite(
            'POST',
            `/api/v1/admin/advertisement-contracts/${link.contractId}/targets`,
            { targetType: link.target.targetType, targetId: link.target.targetId },
          );
        } catch (failure) {
          // 이미 광고할 공고면 할 일이 끝난 것이다.
          if (!(failure instanceof HttpError && failure.status === 409)) {
            problems.push(
              `광고할 공고로 연결하지 못했어요(${advertisementErrorMessage(failure, '알 수 없는 이유')}).`,
            );
          }
        }
      }
    } catch (failure) {
      problems.push(
        `계약을 불러오지 못했어요(${advertisementErrorMessage(failure, '알 수 없는 이유')}).`,
      );
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'advertisement-contracts'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'advertisement-exposures'] });
    }
    return problems;
  };
}
