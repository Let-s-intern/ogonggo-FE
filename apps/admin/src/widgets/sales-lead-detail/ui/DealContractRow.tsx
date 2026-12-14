import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Input, Select } from '@ogonggo/ui';
import { enumLabel } from '@ogonggo/api/src/admin';
import { useContractSearch } from '@/entities/advertisement-contract/api/useAdvertisementContracts';
import {
  PAID_CONTRACT_SOURCES,
  sortPickableContracts,
} from '@/entities/advertisement-contract/lib/contract';
import {
  useLinkSalesDealContract,
  useSalesDeals,
  useUnlinkSalesDealContract,
} from '@/entities/sales-deal/api/useSalesDeals';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { AdContractCreateModal } from '@/features/ad-contract-create';
import { advertisementErrorMessage, errorCode } from '@/shared/api/advertisementErrors';

/** 계약 한 줄 글. 배너의 `연결 계약` 고르기(`ContractField`)와 같은 모양이다. */
const contractText = (contract: {
  id: number;
  companyName: string;
  recruitmentTitle: string;
  status: string;
}) =>
  `#${contract.id} ${contract.companyName} · ${contract.recruitmentTitle} (${enumLabel('AdvertisementContractStatus', contract.status)})`;

/**
 * 펼친 딜의 `광고 계약` 줄(PRD `prd-ad-contract-from-deal.md` 프론트 1번, LC-3730). 딜 하나에 계약 하나다.
 *
 * - 연결한 계약이 없으면 `광고 계약 만들기`(딜 값을 채운 모달, `features/ad-contract-create`)와 `기존 계약 연결`(회사명으로 찾아
 *   고르기, 배너의 `연결 계약` 과 같은 검색)을 둔다.
 * - 연결되어 있으면 `#id 회사명 · 공고명 (상태)` 를 계약 상세 링크로 보이고 옆에 `연결 해제` 를 둔다. 해제는 다시 연결할 수 있어
 *   확인 창을 띄우지 않는다.
 *
 * 계약 하나는 지우지 않은 딜 하나에만 붙는다. 고르기 목록은 다른 딜에 붙은 계약에 그 딜 이름을 달고, 그래도 고르면 서버가 409 로
 * 거절해 어느 딜에 붙었는지 안내한다.
 */
export function DealContractRow({ deal }: { deal: SalesDeal }) {
  const [creating, setCreating] = useState(false);
  const [picking, setPicking] = useState(false);
  const unlink = useUnlinkSalesDealContract();
  const contract = deal.advertisementContract;

  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-start">
      <dt className="truncate px-2 py-[7px] text-sm text-gray-500">광고 계약</dt>
      <dd className="flex min-w-0 flex-col gap-2 px-2 py-1 text-sm">
        {contract ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/business/advertisement-contracts/${contract.id}`}
              target="_blank"
              className="min-w-0 text-blue-500 hover:underline"
            >
              {contractText(contract)}
            </Link>
            <Button
              size="sm"
              variant="ghost"
              disabled={unlink.isPending}
              onClick={() => unlink.mutate(deal.id)}
            >
              {unlink.isPending ? '해제 중' : '연결 해제'}
            </Button>
          </div>
        ) : picking ? (
          <ContractPicker deal={deal} onClose={() => setPicking(false)} />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
              광고 계약 만들기
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
              기존 계약 연결
            </Button>
          </div>
        )}
        {unlink.isError ? (
          <p className="text-xs text-red-600">
            {advertisementErrorMessage(unlink.error, '연결을 해제하지 못했습니다.')}
          </p>
        ) : null}
      </dd>
      {creating ? <AdContractCreateModal deal={deal} onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

/** 회사명으로 계약을 찾아 이 딜에 연결한다. 처음 검색어는 리드 회사명이다. */
function ContractPicker({ deal, onClose }: { deal: SalesDeal; onClose: () => void }) {
  const [keyword, setKeyword] = useState(deal.salesLead.companyName);
  const [picked, setPicked] = useState('');
  const { data = [], isFetching } = useContractSearch(keyword, PAID_CONTRACT_SOURCES);
  const { data: deals = [] } = useSalesDeals();
  const link = useLinkSalesDealContract();
  /** 계약 id → 그 계약이 붙은 다른 딜. 딜 목록이 지운 딜을 빼므로 지운 딜의 연결은 없다. */
  const linkedDeals = new Map(
    deals.flatMap((other) =>
      other.id !== deal.id && other.advertisementContract
        ? [[other.advertisementContract.id, other] as const]
        : [],
    ),
  );
  const options = [
    {
      value: '',
      label: isFetching && data.length === 0 ? '찾는 중' : `${data.length}건 중 고르기`,
    },
    ...sortPickableContracts(data, (id) => linkedDeals.has(id)).map((candidate) => {
      const other = linkedDeals.get(candidate.id);
      return {
        value: String(candidate.id),
        label: `${contractText(candidate)}${other ? ` - 딜 '${other.name}'에 연결됨` : ''}`,
      };
    }),
  ];

  const errorMessage = () => {
    if (errorCode(link.error) === 'ADVERTISEMENT_CONTRACT_LINKED_TO_OTHER_DEAL') {
      const other = linkedDeals.get(Number(picked));
      if (other) {
        return `딜 '${other.name}'(${other.salesLead.companyName})에 연결된 계약이에요. 그 딜에서 연결을 해제한 뒤 다시 연결해 주세요.`;
      }
    }
    return advertisementErrorMessage(link.error, '계약을 연결하지 못했습니다.');
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="연결할 계약 회사명 검색"
          placeholder="회사명으로 찾기"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPicked('');
          }}
          className="h-9 w-44 text-sm"
        />
        <Select
          aria-label="연결할 계약"
          options={options}
          value={picked}
          onChange={(event) => {
            setPicked(event.target.value);
            link.reset();
          }}
          className="h-9 min-w-0 flex-1 text-sm"
        />
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          disabled={!picked || link.isPending}
          onClick={() =>
            link.mutate(
              { id: deal.id, advertisementContractId: Number(picked) },
              { onSuccess: onClose },
            )
          }
        >
          {link.isPending ? '연결 중' : '연결'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          취소
        </Button>
      </div>
      {link.isError ? <p className="text-xs text-red-600">{errorMessage()}</p> : null}
    </div>
  );
}
