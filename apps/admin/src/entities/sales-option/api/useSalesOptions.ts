import { useQuery } from '@tanstack/react-query';
import { listSalesOptions } from '@ogonggo/api/src/admin';
import { type SalesOptionKind, salesOptionsOfKind } from '@/entities/sales-option/model/options';
import { unwrapData } from '@/shared/api/unwrapData';

/**
 * 세일즈 옵션 목록. 모든 종류를 한 번에 읽어 한 캐시에 두고, 훅마다 종류 하나를 골라 쓴다. 한 화면에서 단계·첫 연락 수단·채널
 * 선택 칸을 함께 그려도 요청은 한 번이다.
 *
 * 옵션은 설정 모달과 리드 표 단계 칸 메뉴에서만 바뀌어 자주 다시 읽지 않는다. 바꾸는 훅(Push 9)이 이 키를 무효화한다.
 */
const SALES_OPTIONS_KEY = ['admin', 'sales-options'] as const;

/** 한 종류의 옵션을 서버 순서대로. */
export function useSalesOptions(kind: SalesOptionKind) {
  return useQuery({
    queryKey: SALES_OPTIONS_KEY,
    queryFn: () => unwrapData(listSalesOptions()),
    staleTime: 5 * 60_000,
    select: (data) => salesOptionsOfKind(data?.items ?? [], kind),
  });
}
