import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { ImportSalesLeadCsvDuplicatePolicy } from '@ogonggo/api/src/admin';
import { Badge, Button, Callout, Input, Modal, Select, cn } from '@ogonggo/ui';
import { useAllSalesLeads, useImportSalesLeadCsv } from '@/entities/sales-lead/api/useSalesLeads';
import { CSV_TEMPLATE_FIELDS } from '@/entities/sales-lead/model/csvTemplate';
import { useSalesOptions } from '@/entities/sales-option/api/useSalesOptions';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { requestCsvMapping, type CsvMappingReply } from '@/shared/api/csvMapping';
import { decodeCsv, parseCsv, type ParsedCsv } from '@/shared/lib/csv';
import { SegmentedToggle } from '@/shared/ui/SegmentedToggle';
import {
  MAX_BYTES,
  MAX_ROWS,
  MEMO_APPEND,
  MEMO_APPEND_LABEL,
  convertRows,
  csvChoices,
  enumValuesOf,
  guessColumns,
  mappedFields,
  rowErrors,
  rowKinds,
  syncValues,
  toTemplateFile,
  unresolvedValueCount,
  type CsvChoices,
  type CsvMapping,
  type ImportKind,
} from '../model/csvMapping';
import { duplicateMarks, type DuplicateMark } from '../model/csvDuplicates';

/** 원본 파일 한도. 변환하면 쓰지 않는 열이 빠져 작아지므로 백엔드 한도(1MB)보다 넉넉히 받고, 변환 결과로 다시 잰다. */
const MAX_SOURCE_BYTES = 5 * MAX_BYTES;
const PREVIEW_ROWS = 5;

const IMPORT_KIND_OPTIONS: readonly { value: ImportKind; label: string }[] = [
  { value: 'LEAD', label: '리드' },
  { value: 'CUSTOMER', label: '고객사' },
];

const DUPLICATE_POLICY_OPTIONS: readonly {
  value: ImportSalesLeadCsvDuplicatePolicy;
  label: string;
}[] = [
  { value: 'SKIP', label: '기존 유지' },
  { value: 'OVERWRITE', label: '파일 값으로 덮어쓰기' },
  { value: 'CREATE', label: '그래도 새로 추가' },
];

const DUPLICATE_POLICY_HINTS: Record<ImportSalesLeadCsvDuplicatePolicy, string> = {
  SKIP: '이미 있는 사람과 같은 행은 넣지 않고 건너뛰어요.',
  OVERWRITE:
    '이미 있는 사람의 칸 중 파일에 값이 있는 칸만 파일 값으로 바꿔요. 파일의 빈 칸은 기존 값을 둬요.',
  CREATE: '이미 있는 사람과 같아도 새 행으로 넣어요.',
};

/** AI 에 알려 주는 양식 칸. 선택지 칸은 고를 수 있는 값(옵션 이름이나 enum 이름)과 라벨을 함께 보낸다. */
const aiTargets = (choices: CsvChoices) =>
  CSV_TEMPLATE_FIELDS.map((field) => ({
    key: field.key,
    required: field.required,
    options: choices[field.key],
  }));

interface Loaded {
  fileName: string;
  parsed: ParsedCsv;
}

/**
 * 리드 CSV 가져오기(백엔드 LC-3686). 운영자가 가진 아무 CSV 를 올리면 열을 양식 칸에 짝지어 백엔드 양식으로 바꿔 보낸다.
 *
 * 1. 파일을 고르면 헤더 이름으로 먼저 짝짓고(`guessColumns`), 바로 AI 에 헤더를 보내 매핑을 받는다.
 * 2. 운영자는 드롭다운으로 고치거나, 아래 입력줄에 문장으로 요청해 AI 가 고치게 한다. AI 가 바꾼 칸은 파랗게 보인다.
 * 3. 바뀐 결과를 앞 5행 미리보기로 보고 가져온다. 값 검증은 그대로 백엔드가 한다(한 행이라도 틀리면 전부 거절).
 *
 * AI 에는 헤더와 선택지 칸(단계·첫 연락 수단·추가 연락수단·카테고리·구분) 열의 고유값만 간다. 이름·연락처·메모 같은 행 데이터는 보내지
 * 않는다. AI 를 쓸 수 없으면(설정 없음·실패) 이름 매칭과 수동 수정만으로 진행한다.
 *
 * 단계·첫 연락 수단·추가 연락수단·카테고리 선택지는 세일즈 옵션 목록이다. 목록을 받기 전에 매핑하면 모든 값이 `모름` 이 되므로 그때까지 파일을
 * 고르지 못하게 한다.
 *
 * 리드와 고객사는 한 표라 가져오기도 하나다. `가져올 구분` 은 구분 열이 없거나 빈 행에 쓰고, 서버로 가는 파일의 구분 칸에
 * 실린다. 구분 열에 적힌 값은 그대로 따른다. 고객사 탭에서 열면 고객사가 기본(`defaultKind`)이다.
 */
export function SalesLeadCsvImportModal({
  defaultKind = 'LEAD',
  onClose,
}: {
  defaultKind?: ImportKind;
  onClose: () => void;
}) {
  const [importKind, setImportKind] = useState<ImportKind>(defaultKind);
  const [duplicatePolicy, setDuplicatePolicy] = useState<ImportSalesLeadCsvDuplicatePolicy>('SKIP');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<CsvMapping>({ columns: {}, values: {} });
  const [aiChanged, setAiChanged] = useState<Set<string>>(new Set());
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPending, setAiPending] = useState(false);
  const [instruction, setInstruction] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const upload = useImportSalesLeadCsv();
  const thisYear = new Date().getFullYear();
  const stages = useSalesOptions('STAGE');
  const sources = useSalesOptions('SOURCE');
  const contactChannels = useSalesOptions('CONTACT_CHANNEL');
  const categories = useSalesOptions('CATEGORY');
  const choices = useMemo(
    () =>
      csvChoices({
        STAGE: stages.data,
        SOURCE: sources.data,
        CONTACT_CHANNEL: contactChannels.data,
        CATEGORY: categories.data,
      }),
    [stages.data, sources.data, contactChannels.data, categories.data],
  );
  // 훅들이 한 쿼리를 나눠 쓰므로 하나만 봐도 된다.
  const optionsReady = stages.isSuccess;

  const applyMapping = (parsed: ParsedCsv, next: CsvMapping) =>
    setMapping({ columns: next.columns, values: syncValues(parsed, next, choices) });

  const askAi = async (parsed: ParsedCsv, current: CsvMapping, text?: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiPending(true);
    setAiError(null);
    try {
      const reply: CsvMappingReply = await requestCsvMapping(
        {
          headers: parsed.headers,
          targets: aiTargets(choices),
          enumValues: enumValuesOf(parsed, current.columns),
          current,
          instruction: text,
        },
        controller.signal,
      );
      /*
       * 받은 헤더 밖의 키는 버리고, 빠진 헤더는 지금 값을 둔다. 한 칸에 두 열은 서버가 이미 걸렀다.
       * 처음 매핑에서 AI 가 비워 둔 칸은 이름 매칭 결과를 그대로 둔다(그 칸을 AI 가 다른 열에 주지 않았을 때만). 채팅 수정은
       * 운영자가 `가져오지 않게` 를 요청할 수 있어 AI 답을 그대로 따른다.
       */
      const columns: CsvMapping['columns'] = {};
      const aiFields = new Set(Object.values(reply.columns).filter(Boolean));
      for (const header of parsed.headers) {
        const field = reply.columns[header];
        const kept = current.columns[header] ?? null;
        if (field === undefined) columns[header] = kept;
        else if (field === null && !text && kept && !aiFields.has(kept)) columns[header] = kept;
        else columns[header] = field;
      }
      const values: CsvMapping['values'] = { ...current.values };
      for (const [fieldKey, map] of Object.entries(reply.values)) {
        values[fieldKey] = { ...values[fieldKey] };
        for (const [rawValue, option] of Object.entries(map)) {
          if (option) values[fieldKey][rawValue] = option;
        }
      }
      setAiChanged(
        new Set(parsed.headers.filter((header) => columns[header] !== current.columns[header])),
      );
      applyMapping(parsed, { columns, values });
      setAiNote(reply.note || (text ? '요청대로 매핑을 고쳤어요.' : 'AI 가 매핑을 채웠어요.'));
      if (text) setInstruction('');
    } catch (error) {
      if (controller.signal.aborted) return;
      setAiError(
        error instanceof Error
          ? `${error.message} 이름 매칭으로 채운 칸을 확인하고 직접 고쳐 주세요.`
          : 'AI 매핑을 받지 못했습니다.',
      );
    } finally {
      if (abortRef.current === controller) setAiPending(false);
    }
  };

  const pickFile = async (file: File | null) => {
    upload.reset();
    setFileError(null);
    setAiNote(null);
    setAiError(null);
    setAiChanged(new Set());
    if (!file) return;
    if (file.size > MAX_SOURCE_BYTES) {
      setFileError('5MB 이하 파일만 올릴 수 있어요.');
      return;
    }
    const parsed = parseCsv(decodeCsv(await file.arrayBuffer()));
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setFileError('첫 줄에 열 이름이 있고 그 아래에 한 행 이상 있는 CSV 를 올려 주세요.');
      return;
    }
    if (parsed.rows.length > MAX_ROWS) {
      setFileError(
        `한 번에 ${MAX_ROWS.toLocaleString()}행까지 가져올 수 있어요. 지금 ${parsed.rows.length.toLocaleString()}행입니다.`,
      );
      return;
    }
    const initial: CsvMapping = { columns: guessColumns(parsed.headers), values: {} };
    setLoaded({ fileName: file.name, parsed });
    applyMapping(parsed, initial);
    void askAi(parsed, {
      columns: initial.columns,
      values: syncValues(parsed, initial, choices),
    });
  };

  const reset = () => {
    abortRef.current?.abort();
    setLoaded(null);
    setMapping({ columns: {}, values: {} });
    upload.reset();
  };

  return (
    <Modal
      open
      title="CSV 가져오기"
      description={loaded ? `${loaded.fileName} · ${loaded.parsed.rows.length}행` : undefined}
      onClose={onClose}
      className="w-[min(64rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto"
    >
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <span className="text-sm font-bold text-gray-900">가져올 구분</span>
        <SegmentedToggle
          label="가져올 구분"
          options={IMPORT_KIND_OPTIONS}
          value={importKind}
          onChange={setImportKind}
        />
        <span className="text-xs text-gray-500">
          구분 열이 없거나 빈 행에 씁니다. 구분 열에 적힌 값은 그대로 따릅니다.
        </span>
      </div>
      {loaded ? (
        <MappingStep
          parsed={loaded.parsed}
          mapping={mapping}
          choices={choices}
          importKind={importKind}
          duplicatePolicy={duplicatePolicy}
          onDuplicatePolicyChange={setDuplicatePolicy}
          thisYear={thisYear}
          aiChanged={aiChanged}
          aiNote={aiNote}
          aiError={aiError}
          aiPending={aiPending}
          instruction={instruction}
          onInstructionChange={setInstruction}
          onAsk={() => {
            if (instruction.trim()) void askAi(loaded.parsed, mapping, instruction.trim());
          }}
          onColumnChange={(header, fieldKey) => {
            const columns = { ...mapping.columns };
            // 한 양식 칸에는 원본 열 하나만. 다른 열이 이미 그 칸이면 그 열을 비운다. 메모 끝 덧붙이기는 여러 열이 같이 쓴다.
            if (fieldKey && fieldKey !== MEMO_APPEND) {
              for (const [other, value] of Object.entries(columns)) {
                if (value === fieldKey) columns[other] = null;
              }
            }
            columns[header] = fieldKey;
            setAiChanged(new Set());
            applyMapping(loaded.parsed, { ...mapping, columns });
          }}
          onValueChange={(fieldKey, rawValue, option) =>
            setMapping({
              ...mapping,
              values: {
                ...mapping.values,
                [fieldKey]: { ...mapping.values[fieldKey], [rawValue]: option },
              },
            })
          }
          upload={upload}
          onBack={reset}
          onClose={onClose}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-gray-600">
            가진 CSV 를 그대로 올리세요. 열 이름을 보고 리드 양식 칸에 짝지어 드려요. 엑셀에서 CSV
            로 저장한 파일도 됩니다. AI 에는 첫 줄(열 이름)과 단계·첫 연락 수단 같은 분류 값만
            보내고, 이름·연락처는 보내지 않아요. 구분 열에 적힌 행은 그 구분으로, 구분이 없는 행은
            위에서 고른 구분으로 들어가요.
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
            disabled={!optionsReady}
            onChange={(event) => void pickFile(event.target.files?.[0] ?? null)}
            className="text-sm text-gray-700 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold"
          />
          {stages.isError ? (
            <Callout tone="error">
              단계·첫 연락 수단 목록을 불러오지 못해 파일을 고를 수 없어요. 잠시 뒤 다시 열어
              주세요.
            </Callout>
          ) : null}
          {fileError ? <Callout tone="error">{fileError}</Callout> : null}
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              취소
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

const NONE = '';

function MappingStep({
  parsed,
  mapping,
  choices,
  importKind,
  duplicatePolicy,
  onDuplicatePolicyChange,
  thisYear,
  aiChanged,
  aiNote,
  aiError,
  aiPending,
  instruction,
  onInstructionChange,
  onAsk,
  onColumnChange,
  onValueChange,
  upload,
  onBack,
  onClose,
}: {
  parsed: ParsedCsv;
  mapping: CsvMapping;
  choices: CsvChoices;
  importKind: ImportKind;
  duplicatePolicy: ImportSalesLeadCsvDuplicatePolicy;
  onDuplicatePolicyChange: (policy: ImportSalesLeadCsvDuplicatePolicy) => void;
  thisYear: number;
  aiChanged: Set<string>;
  aiNote: string | null;
  aiError: string | null;
  aiPending: boolean;
  instruction: string;
  onInstructionChange: (value: string) => void;
  onAsk: () => void;
  onColumnChange: (header: string, fieldKey: string | null) => void;
  onValueChange: (fieldKey: string, rawValue: string, option: string | null) => void;
  upload: ReturnType<typeof useImportSalesLeadCsv>;
  onBack: () => void;
  onClose: () => void;
}) {
  const fields = useMemo(() => mappedFields(mapping), [mapping]);
  const converted = useMemo(
    () => convertRows(parsed, mapping, thisYear, choices, importKind),
    [parsed, mapping, thisYear, choices, importKind],
  );
  const kinds = rowKinds(fields, converted, choices);
  const companyIndex = fields.indexOf('회사명');
  /*
   * 서버가 거절할 행은 미리 찾아 오류로 보이고, 가져오기는 그 행을 빼고 보낸다(`오류 행 빼고 가져오기`). 서버는 한 행이라도
   * 틀리면 파일 전체를 거절해서, 빼지 않으면 나머지도 들어가지 않는다.
   */
  const errors = useMemo(() => rowErrors(fields, converted, choices), [fields, converted, choices]);
  const errorIndexes = useMemo(() => new Set(errors.map((error) => error.index)), [errors]);
  const keptKinds = kinds.filter((_, index) => !errorIndexes.has(index));
  const customerCount = keptKinds.filter((kind) => kind === 'CUSTOMER').length;
  const leadCount = keptKinds.filter((kind) => kind === 'LEAD').length;
  const keptCount = parsed.rows.length - errorIndexes.size;
  const unresolved = unresolvedValueCount(mapping);
  const file = useMemo(() => {
    const kept = { ...parsed, rows: parsed.rows.filter((_, index) => !errorIndexes.has(index)) };
    return toTemplateFile(kept, mapping, thisYear, choices, importKind);
  }, [parsed, mapping, thisYear, choices, importKind, errorIndexes]);
  /*
   * 이미 있는 사람·파일 앞 행과 같은 행. 서버가 같은 규칙으로 다시 판단하므로 안내다. 이미 있는 행 목록을 읽는 동안에는
   * 파일 안 중복만 보인다.
   */
  const existing = useAllSalesLeads(true);
  const marks = useMemo(
    () => duplicateMarks(fields, converted, existing.data ?? [], errorIndexes),
    [fields, converted, existing.data, errorIndexes],
  );
  const existingCount = marks.filter((mark) => mark === 'EXISTING').length;
  const inFileCount = marks.filter((mark) => mark === 'IN_FILE').length;
  // 서버가 준 행 번호는 오류 행을 뺀 파일의 번호다. 원본 파일의 번호로 되돌린다.
  const keptRowNumbers = parsed.rows
    .map((_, index) => index)
    .filter((index) => !errorIndexes.has(index))
    .map((index) => index + 2);
  const tooBig = file.size > MAX_BYTES;
  const canImport =
    companyIndex >= 0 && keptCount > 0 && !tooBig && !upload.isPending && !upload.isSuccess;
  // 이유별 행 번호. 헤더를 1행으로 센 번호이고 빈 줄은 세지 않는다.
  const errorSummary = [...new Set(errors.flatMap((error) => error.reasons))].map((reason) => {
    const rows = errors
      .filter((error) => error.reasons.includes(reason))
      .map((error) => error.index + 2);
    return { reason, rows };
  });

  const submitChat = (event: FormEvent) => {
    event.preventDefault();
    onAsk();
  };

  if (upload.isSuccess && upload.data) {
    return (
      <div className="flex flex-col gap-4">
        <Callout tone="success">
          <p>
            새로 {upload.data.createdCount}명 · 덮어쓴 {upload.data.overwrittenCount ?? 0}명 ·
            건너뛴 {upload.data.skippedCount}명
            {errorIndexes.size > 0 ? ` · 오류로 뺀 ${errorIndexes.size}행` : ''}
          </p>
          {upload.data.skippedRowNumbers?.length ? (
            <p className="text-xs">
              건너뛴 행:{' '}
              {upload.data.skippedRowNumbers
                .slice(0, 30)
                .map((row) => keptRowNumbers[row - 2] ?? row)
                .join(', ')}
              {upload.data.skippedRowNumbers.length > 30
                ? ` 외 ${upload.data.skippedRowNumbers.length - 30}행`
                : ''}
            </p>
          ) : null}
        </Callout>
        <div className="flex justify-end">
          <Button onClick={onClose}>닫기</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-bold text-gray-900">열 짝짓기</h3>
        <div className="overflow-hidden rounded-lg border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-semibold">원본 열</th>
                <th className="px-3 py-2 font-semibold">예시 값</th>
                <th className="w-56 px-3 py-2 font-semibold">가져올 칸</th>
              </tr>
            </thead>
            <tbody>
              {parsed.headers.map((header, index) => {
                const sample = parsed.rows.find((row) => (row[index] ?? '').trim())?.[index] ?? '';
                return (
                  <tr
                    key={header}
                    className={cn(
                      'border-t border-gray-100',
                      aiChanged.has(header) && 'bg-blue-50/60',
                    )}
                  >
                    <td className="px-3 py-1.5 font-medium text-gray-900">{header}</td>
                    <td className="max-w-64 truncate px-3 py-1.5 text-gray-500" title={sample}>
                      {sample || '-'}
                    </td>
                    <td className="px-3 py-1.5">
                      <Select
                        aria-label={`${header} 가져올 칸`}
                        className="h-9 text-sm"
                        value={mapping.columns[header] ?? NONE}
                        onChange={(event) => onColumnChange(header, event.target.value || null)}
                        options={[
                          { value: NONE, label: '가져오지 않음' },
                          ...CSV_TEMPLATE_FIELDS.map((field) => ({
                            value: field.key,
                            label: field.required ? `${field.key} (필수)` : field.key,
                          })),
                          { value: MEMO_APPEND, label: MEMO_APPEND_LABEL },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {Object.entries(mapping.values).some(([, map]) => Object.keys(map).length > 0) ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-gray-900">선택지 값 짝짓기</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {Object.entries(mapping.values).map(([fieldKey, map]) => {
              const options = choices[fieldKey] ?? [];
              if (Object.keys(map).length === 0) return null;
              return (
                <div key={fieldKey} className="rounded-lg border border-gray-200 p-3">
                  <p className="pb-2 text-xs font-semibold text-gray-500">{fieldKey}</p>
                  <ul className="flex flex-col gap-1.5">
                    {Object.entries(map).map(([rawValue, option]) => (
                      <li key={rawValue} className="flex items-center gap-2 text-sm">
                        <span className="w-28 truncate text-gray-900" title={rawValue}>
                          {rawValue}
                        </span>
                        <span aria-hidden className="text-gray-400">
                          →
                        </span>
                        <Select
                          aria-label={`${fieldKey} ${rawValue}`}
                          className={cn('h-8 flex-1 text-sm', !option && 'border-orange-300')}
                          value={option ?? NONE}
                          onChange={(event) =>
                            onValueChange(fieldKey, rawValue, event.target.value || null)
                          }
                          options={[{ value: NONE, label: '모름 (그대로 보냄)' }, ...options]}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-2 rounded-lg bg-gray-50 p-3">
        <form onSubmit={submitChat} className="flex gap-2">
          <Input
            value={instruction}
            onChange={(event) => onInstructionChange(event.target.value)}
            placeholder="AI 에게 매핑 수정 요청 — 예: 비고는 메모로 넣고, '진행중' 은 컨택으로"
            aria-label="AI 에게 매핑 수정 요청"
            className="h-10 flex-1 text-sm"
            maxLength={500}
          />
          <Button type="submit" size="sm" disabled={aiPending || !instruction.trim()}>
            {aiPending ? 'AI 생각 중' : 'AI 에게 요청'}
          </Button>
        </form>
        {aiPending && !aiNote ? (
          <p className="text-xs text-gray-500">✦ AI 가 열을 짝짓는 중이에요…</p>
        ) : null}
        {aiNote ? <p className="text-xs text-blue-700">✦ {aiNote}</p> : null}
        {aiError ? <p className="text-xs text-orange-700">{aiError}</p> : null}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-sm font-bold text-gray-900">중복 행</h3>
          <SegmentedToggle
            label="중복 행"
            options={DUPLICATE_POLICY_OPTIONS}
            value={duplicatePolicy}
            onChange={onDuplicatePolicyChange}
          />
        </div>
        <p className="text-xs text-gray-500">
          {DUPLICATE_POLICY_HINTS[duplicatePolicy]} 같은 사람은 이메일이 같거나, 회사명과 이름이
          같은 사람이에요. 파일 안에서 같은 사람이 또 나오면 앞 행만 써요.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-bold text-gray-900">
          미리보기{' '}
          <span className="font-normal text-gray-500">
            앞 {Math.min(PREVIEW_ROWS, converted.length)}행 · 리드 {leadCount}행 · 고객사{' '}
            {customerCount}행{errorIndexes.size > 0 ? ` · 오류 ${errorIndexes.size}행` : ''}
            {existingCount > 0 ? ` · 기존 있음 ${existingCount}행` : ''}
            {inFileCount > 0 ? ` · 파일 안 중복 ${inFileCount}행` : ''}
            {existing.isPending ? ' · 기존 행 확인 중' : ''}
          </span>
        </h3>
        {fields.length === 0 ? (
          <p className="text-sm text-gray-500">가져올 칸을 하나 이상 골라 주세요.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr>
                  <th className="px-2.5 py-2 font-semibold whitespace-nowrap">들어갈 곳</th>
                  {fields.map((field) => (
                    <th key={field} className="px-2.5 py-2 font-semibold whitespace-nowrap">
                      {field}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {converted.slice(0, PREVIEW_ROWS).map((row, rowIndex) => (
                  <tr
                    key={rowIndex}
                    className={cn(
                      'border-t border-gray-100',
                      errorIndexes.has(rowIndex)
                        ? 'bg-orange-50'
                        : kinds[rowIndex] === 'CUSTOMER' && 'bg-blue-50/60',
                    )}
                  >
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {errorIndexes.has(rowIndex) ? (
                        <span className="text-orange-700">오류 (빼고 보냄)</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <KindMarker kind={kinds[rowIndex] ?? null} />
                          <DuplicateMarker mark={marks[rowIndex] ?? null} />
                        </span>
                      )}
                    </td>
                    {row.map((cell, cellIndex) => (
                      <td
                        key={cellIndex}
                        className="max-w-48 truncate px-2.5 py-1.5 text-gray-900"
                        title={cell}
                      >
                        {cell || <span className="text-gray-300">-</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {companyIndex < 0 ? (
        <Callout tone="error">
          회사명은 필수예요. 회사명이 든 열을 `회사명` 칸에 짝지어 주세요.
        </Callout>
      ) : errors.length > 0 ? (
        <Callout tone="warning">
          <p>
            서버가 받지 않을 오류 행이 {errorIndexes.size}개 있어요. 가져오기는 이 행을 빼고 나머지{' '}
            {keptCount}행만 보내요. 고치려면 원본 파일을 고쳐 다시 올리거나 위에서 짝을 고쳐 주세요.
          </p>
          <ul className="mt-1 list-disc pl-5">
            {errorSummary.map(({ reason, rows }) => (
              <li key={reason}>
                {reason} {rows.length}행 ({rows.slice(0, 20).join(', ')}
                {rows.length > 20 ? ` 외 ${rows.length - 20}행` : ''}행)
              </li>
            ))}
          </ul>
        </Callout>
      ) : null}
      {unresolved > 0 ? (
        <Callout tone="warning">
          선택지를 정하지 못한 값이 {unresolved}개 있어요. 그 값이 든 행은 오류 행으로 빠져요.
        </Callout>
      ) : null}
      {tooBig ? (
        <Callout tone="error">바꾼 파일이 1MB 를 넘어요. 파일을 나눠 올려 주세요.</Callout>
      ) : null}
      {upload.isError ? (
        <Callout tone="error" className="whitespace-pre-wrap">
          {serverErrorMessage(upload.error) ?? '가져오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'}
        </Callout>
      ) : null}

      <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          다른 파일 고르기
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            취소
          </Button>
          <Button
            type="button"
            disabled={!canImport}
            onClick={() => upload.mutate({ file, duplicatePolicy })}
          >
            {upload.isPending
              ? '가져오는 중'
              : errorIndexes.size > 0
                ? `오류 행 빼고 ${keptCount}행 가져오기`
                : `${parsed.rows.length}행 가져오기`}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** 미리보기 행이 들어갈 탭. 고객사는 파란 배지로 리드와 나눠 보이고, 구분 값을 못 읽은 행은 서버가 오류로 알린다. */
function KindMarker({ kind }: { kind: 'LEAD' | 'CUSTOMER' | null }) {
  if (kind === 'CUSTOMER') return <Badge tone="main">고객사</Badge>;
  if (kind === 'LEAD') return <span className="text-gray-500">리드</span>;
  return <span className="text-orange-700">구분 오류</span>;
}

/** 미리보기 행의 중복 표시. 서버가 정책대로 처리한다. */
function DuplicateMarker({ mark }: { mark: DuplicateMark }) {
  if (mark === 'EXISTING') return <Badge tone="neutral">기존 있음</Badge>;
  if (mark === 'IN_FILE') return <span className="text-gray-500">파일 안 중복</span>;
  return null;
}
