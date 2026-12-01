import { useState, type FormEvent } from 'react';
import { Button, Callout, Modal } from '@ogonggo/ui';
import { useImportSalesLeadCsv } from '@/entities/sales-lead/api/useSalesLeads';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';

/** 서버 업로드 한도(관리자 API 기본 1MB). 먼저 막아 큰 파일을 올렸다가 기다리게 하지 않는다. */
const MAX_FILE_BYTES = 1024 * 1024;

/**
 * CSV 가져오기(백엔드 LC-3686 `CSV 양식`). 정해진 양식만 받고 전부 아니면 전무다 — 한 행이라도 틀리면 아무것도 넣지
 * 않고 행별 문제를 message 로 준다. 같은 연락처는 건너뛰고 그 수를 알려 준다.
 *
 * 양식 파일은 정적 파일(`public/sales-lead-template.csv`)이다. 열은 백엔드 PR 의 양식 순서 그대로다.
 */
export function SalesLeadCsvImportModal({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const mutation = useImportSalesLeadCsv();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (file) mutation.mutate(file);
  };

  return (
    <Modal open title="CSV 가져오기" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-sm text-gray-600">
          한 행에 리드 한 명입니다. 회사명만 필수이고 열 순서는 자유예요. 한 행이라도 틀리면
          아무것도 들어가지 않아요. 같은 연락처의 리드가 이미 있으면 건너뜁니다.
        </p>
        <a
          href="/sales-lead-template.csv"
          download
          className="self-start text-sm text-blue-500 underline"
        >
          양식 내려받기
        </a>

        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV 파일"
          onChange={(event) => {
            const picked = event.target.files?.[0] ?? null;
            mutation.reset();
            if (picked && picked.size > MAX_FILE_BYTES) {
              setFile(null);
              setSizeError('1MB 이하 파일만 올릴 수 있어요.');
              return;
            }
            setSizeError(null);
            setFile(picked);
          }}
          className="text-sm text-gray-700 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold"
        />

        {sizeError ? <Callout tone="error">{sizeError}</Callout> : null}
        {mutation.isError ? (
          <Callout tone="error" className="whitespace-pre-wrap">
            {serverErrorMessage(mutation.error) ??
              '가져오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
          </Callout>
        ) : null}
        {mutation.isSuccess && mutation.data ? (
          <Callout tone="success">
            {mutation.data.createdCount}명을 추가했어요.
            {mutation.data.skippedCount > 0
              ? ` 연락처가 같은 ${mutation.data.skippedCount}명은 건너뛰었어요.`
              : ''}
          </Callout>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {mutation.isSuccess ? '닫기' : '취소'}
          </Button>
          {mutation.isSuccess ? null : (
            <Button type="submit" disabled={!file || mutation.isPending}>
              {mutation.isPending ? '가져오는 중' : '가져오기'}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
