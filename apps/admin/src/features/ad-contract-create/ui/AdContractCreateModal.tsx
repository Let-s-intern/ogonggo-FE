import { useState } from 'react';
import { Button, Callout, Checkbox, Field, Input, Modal, Select } from '@ogonggo/ui';
import {
  enumOptions,
  type CreateAdminAdvertisementContractRequestPromotionTarget,
} from '@ogonggo/api/src/admin';
import { useCreateContract } from '@/entities/advertisement-contract/api/useAdvertisementContracts';
import { useAdvertisementProducts } from '@/entities/advertisement-product/api/useAdvertisementProducts';
import { productLabel } from '@/entities/advertisement-product/lib/product';
import type { SalesDeal } from '@/entities/sales-deal/model/types';
import { advertisementErrorMessage } from '@/shared/api/advertisementErrors';

/** 서버 한도(`CreateAdminAdvertisementContractRequest`). */
const COMPANY_NAME_MAX = 150;
const CONTRACT_NAME_MAX = 255;
const TITLE_MAX = 255;
const MAX_PRODUCTS = 20;

/** 붙일 상품 한 줄. 상품 id 는 고르기 전이면 빈 글자다. */
interface ProductRow {
  key: number;
  productId: string;
  startDate: string;
  endDate: string;
}

/**
 * 광고 계약 만들기(PRD `prd-ad-contract-from-deal.md` 프론트 1번, LC-3730). 협의를 마친 뒤 만드는 계약이라 처음부터
 * 승인이다. 상품은 여럿 붙일 수 있고(같은 상품을 기간을 나눠 여러 번도) 없어도 된다.
 *
 * 딜에서 열면 회사명은 리드 회사, 계약 이름은 딜 이름, 담당자는 리드로 미리 채우고, 저장하면 계약을 만들고 이 딜에 연결한다.
 * 딜에는 금액·기간이 없어(LC-3740) 결제와 상품 기간은 여기서 넣는다. 광고 계약 목록에서는 딜 없이 연다
 * (`prd-ad-contract-list-create.md`). 모든 칸이 빈 값으로 시작하고 딜에 연결하지 않는다. 딜 연결은 딜의 `기존 계약 연결` 로
 * 한다.
 *
 * 계약 이름은 필수이고 목록·상세·딜의 계약 줄에 보인다. 공고명은 고른다(빈 값이면 서버가 없는 값으로 둔다). 매출은 승인·진행
 * 중·완료이고 결제 완료인 계약의 금액이다. 배너·광고 공고 노출 세팅과 광고할 공고 연결은 만든 뒤 계약 상세에서 한다.
 */
export function AdContractCreateModal({
  deal,
  onClose,
  onCreated,
}: {
  /** 없으면 빈 값으로 시작하고 딜에 연결하지 않는다. */
  deal?: SalesDeal;
  onClose: () => void;
  /** 만든 계약 id. 딜 목록은 다시 읽는다. */
  onCreated?: (contractId: number) => void;
}) {
  const create = useCreateContract();
  const products = useAdvertisementProducts();
  const [companyName, setCompanyName] = useState(deal?.salesLead.companyName ?? '');
  const [contractName, setContractName] = useState(deal?.name ?? '');
  const [recruitmentTitle, setRecruitmentTitle] = useState('');
  const [promotionTarget, setPromotionTarget] =
    useState<NonNullable<CreateAdminAdvertisementContractRequestPromotionTarget>>('JOB');
  const [amount, setAmount] = useState('');
  const [paid, setPaid] = useState(false);
  const [paidDate, setPaidDate] = useState('');
  const [recruitmentUrl, setRecruitmentUrl] = useState('');
  const [managerName, setManagerName] = useState(deal?.salesLead.name ?? '');
  const [email, setEmail] = useState(deal?.salesLead.email ?? '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const newRow = (key: number): ProductRow => ({ key, productId: '', startDate: '', endDate: '' });
  const [rows, setRows] = useState<ProductRow[]>(() => [newRow(1)]);

  const amountInvalid = amount !== '' && !/^\d+$/.test(amount);
  const nameMissing = companyName.trim() === '';
  const contractNameMissing = contractName.trim() === '';
  const rowProblem = (row: ProductRow) => {
    if (!row.productId) return '상품을 고르거나 이 줄을 빼 주세요.';
    if (!row.startDate || !row.endDate) return '게시 시작일과 종료일을 넣어 주세요.';
    if (row.startDate > row.endDate) return '게시 시작일은 종료일과 같거나 앞서야 해요.';
    return null;
  };
  const canSave =
    !nameMissing &&
    !contractNameMissing &&
    !amountInvalid &&
    rows.every((row) => rowProblem(row) === null) &&
    !create.isPending;

  const changeRow = (key: number, change: Partial<ProductRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const save = () =>
    create.mutate(
      {
        companyName: companyName.trim(),
        contractName: contractName.trim(),
        recruitmentTitle: recruitmentTitle.trim() || null,
        promotionTarget,
        recruitmentUrl: recruitmentUrl.trim() || null,
        managerName: managerName.trim() || null,
        email: email.trim() || null,
        phoneNumber: phoneNumber.trim() || null,
        paymentAmount: amount === '' ? null : Number(amount),
        paid,
        paidDate: paidDate || null,
        products: rows.map((row) => ({
          productId: Number(row.productId),
          startDate: row.startDate,
          endDate: row.endDate,
        })),
        ...(deal ? { salesDealId: deal.id } : {}),
      },
      {
        onSuccess: (contractId) => {
          if (contractId != null) onCreated?.(contractId);
          onClose();
        },
      },
    );

  const productOptions = [
    { value: '', label: '상품 고르기' },
    ...(products.data ?? []).map((product) => ({
      value: String(product.id),
      label: productLabel(product),
    })),
  ];

  return (
    <Modal
      open
      title="광고 계약 만들기"
      description={
        deal
          ? `딜 '${deal.name}' 에 연결하는 승인 계약이에요. 노출 세팅은 만든 뒤 계약 상세에서 해요.`
          : '승인 계약으로 만들어요. 노출 세팅은 만든 뒤 계약 상세에서 해요.'
      }
      onClose={onClose}
      className="w-[min(48rem,calc(100vw-2rem))]"
    >
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field
          label="회사명"
          htmlFor="ad-contract-create-company"
          required
          error={nameMissing ? '회사명을 넣어 주세요.' : undefined}
        >
          <Input
            id="ad-contract-create-company"
            maxLength={COMPANY_NAME_MAX}
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
          />
        </Field>
        <Field
          label="계약 이름"
          htmlFor="ad-contract-create-name"
          required
          error={contractNameMissing ? '계약 이름을 넣어 주세요.' : undefined}
        >
          <Input
            id="ad-contract-create-name"
            maxLength={CONTRACT_NAME_MAX}
            value={contractName}
            onChange={(event) => setContractName(event.target.value)}
          />
        </Field>
        <Field label="공고명" htmlFor="ad-contract-create-title">
          <Input
            id="ad-contract-create-title"
            maxLength={TITLE_MAX}
            placeholder="없으면 비워 두세요"
            value={recruitmentTitle}
            onChange={(event) => setRecruitmentTitle(event.target.value)}
          />
        </Field>
        <Field label="홍보 대상" htmlFor="ad-contract-create-target">
          <Select
            id="ad-contract-create-target"
            options={enumOptions('AdvertisementContractPromotionTarget')}
            value={promotionTarget}
            onChange={(event) =>
              setPromotionTarget(
                event.target
                  .value as NonNullable<CreateAdminAdvertisementContractRequestPromotionTarget>,
              )
            }
          />
        </Field>
        <Field
          label="결제 금액(원)"
          htmlFor="ad-contract-create-amount"
          error={amountInvalid ? '0 이상의 숫자로 입력해 주세요.' : undefined}
        >
          <Input
            id="ad-contract-create-amount"
            inputMode="numeric"
            placeholder="비우면 미정"
            value={amount}
            onChange={(event) => setAmount(event.target.value.trim())}
          />
        </Field>
        <Field
          label="결제일"
          htmlFor="ad-contract-create-paid-date"
          hint="결제 완료인 계약의 금액이 매출이고, 결제일의 달로 셉니다."
        >
          <div className="flex items-center gap-3">
            <Checkbox label="결제 완료" checked={paid} onChange={setPaid} />
            <Input
              id="ad-contract-create-paid-date"
              type="date"
              value={paidDate}
              onChange={(event) => setPaidDate(event.target.value)}
              className="min-w-0 flex-1"
            />
          </div>
        </Field>
        <Field label="공고 링크" htmlFor="ad-contract-create-url" className="sm:col-span-2">
          <Input
            id="ad-contract-create-url"
            type="url"
            placeholder="https://"
            value={recruitmentUrl}
            onChange={(event) => setRecruitmentUrl(event.target.value)}
          />
        </Field>
        <Field label="담당자 이름" htmlFor="ad-contract-create-manager">
          <Input
            id="ad-contract-create-manager"
            maxLength={50}
            value={managerName}
            onChange={(event) => setManagerName(event.target.value)}
          />
        </Field>
        <Field label="담당자 연락처" htmlFor="ad-contract-create-phone">
          <Input
            id="ad-contract-create-phone"
            maxLength={20}
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
          />
        </Field>
        <Field label="담당자 이메일" htmlFor="ad-contract-create-email" className="sm:col-span-2">
          <Input
            id="ad-contract-create-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
      </div>

      <section className="flex flex-col gap-2 pb-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">광고 상품 {rows.length}</h3>
          <Button
            size="sm"
            variant="secondary"
            disabled={rows.length >= MAX_PRODUCTS}
            onClick={() =>
              setRows((current) => [
                ...current,
                newRow(Math.max(0, ...current.map((row) => row.key)) + 1),
              ])
            }
          >
            상품 추가
          </Button>
        </div>
        <p className="text-xs text-gray-500">
          게시 기간은 데이터 집계 기간이에요. 리포트는 이 기간의 데이터만 보여 줘요.
        </p>
        {rows.length === 0 ? (
          <p className="text-sm text-gray-500">상품 없이 만들고 계약 상세에서 붙일 수 있어요.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((row, index) => {
              const problem = rowProblem(row);
              return (
                <li
                  key={row.key}
                  className="flex flex-col gap-1 rounded-md border border-gray-200 p-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      aria-label={`상품 ${index + 1}`}
                      options={productOptions}
                      value={row.productId}
                      disabled={products.isPending}
                      onChange={(event) => changeRow(row.key, { productId: event.target.value })}
                      className="min-w-0 flex-1"
                    />
                    <Input
                      type="date"
                      aria-label={`상품 ${index + 1} 게시 시작일`}
                      value={row.startDate}
                      max={row.endDate || undefined}
                      onChange={(event) => changeRow(row.key, { startDate: event.target.value })}
                      className="h-9 w-36 px-2 text-sm"
                    />
                    <span className="text-sm text-gray-400">~</span>
                    <Input
                      type="date"
                      aria-label={`상품 ${index + 1} 게시 종료일`}
                      value={row.endDate}
                      min={row.startDate || undefined}
                      onChange={(event) => changeRow(row.key, { endDate: event.target.value })}
                      className="h-9 w-36 px-2 text-sm"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setRows((current) => current.filter((item) => item.key !== row.key))
                      }
                    >
                      빼기
                    </Button>
                  </div>
                  {problem ? <p className="text-xs text-gray-500">{problem}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
        {products.isError ? (
          <Callout tone="error">광고 상품 목록을 불러오지 못했습니다.</Callout>
        ) : null}
      </section>

      {create.isError ? (
        <Callout tone="error" className="mb-4">
          {advertisementErrorMessage(create.error, '계약을 만들지 못했습니다.')}
        </Callout>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
          취소
        </Button>
        <Button onClick={save} disabled={!canSave}>
          {create.isPending ? '만드는 중' : deal ? '만들고 딜에 연결' : '만들기'}
        </Button>
      </div>
    </Modal>
  );
}
