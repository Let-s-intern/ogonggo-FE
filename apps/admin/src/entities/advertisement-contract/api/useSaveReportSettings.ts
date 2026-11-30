import { useQueryClient } from '@tanstack/react-query';
import {
  changeAdvertisementReportSettings,
  type ChangeAdminAdvertisementReportSettingsRequest,
} from '@ogonggo/api/src/admin';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 계약 상품의 비즈니스 리포트, CSV, PDF 노출 설정을 저장한다(BE LC-3692). 비즈니스 리포트를 끄면 서버가 CSV, PDF 를 꺼진
 * 값으로 저장해 돌려준다. 성공하면 리포트를 다시 불러온다.
 */
export function useSaveReportSettings(contractId: number, contractProductId: number) {
  const queryClient = useQueryClient();
  return async (settings: ChangeAdminAdvertisementReportSettingsRequest) => {
    const saved = await unwrapData(
      changeAdvertisementReportSettings(contractId, contractProductId, settings),
    );
    await queryClient.invalidateQueries({
      queryKey: ['admin', 'advertisement-contracts', 'report', contractId, contractProductId],
    });
    return saved;
  };
}
