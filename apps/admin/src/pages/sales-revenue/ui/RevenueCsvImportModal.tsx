import { useMemo, useRef, useState } from 'react';
import { Badge, Button, Callout, Input, Modal, Select, cn } from '@ogonggo/ui';
import { useAllSalesLeads, useCreateSalesLead } from '@/entities/sales-lead/api/useSalesLeads';
import {
  MAX_MANUAL_CONTRACTS_PER_IMPORT,
  useImportManualContracts,
} from '@/entities/sales-revenue/api/useRevenueContracts';
import {
  type ImportManualContractsResult,
  contractStatusName,
} from '@/entities/sales-revenue/model/revenueContract';
import type { TableDocumentEditor } from '@/entities/sales-table/api/useSalesTable';
import {
  PROPERTY_TYPES,
  type PropertyType,
  type SalesTable,
} from '@/entities/sales-table/model/types';
import { serverErrorMessage } from '@/shared/api/authErrorMessages';
import { normalizeCompanyName } from '@/shared/lib/companyName';
import { decodeCsv, parseCsv, type ParsedCsv } from '@/shared/lib/csv';
import { formatCount } from '@/shared/lib/format';
import { Popover } from '@/shared/ui/Popover';
import {
  CLIENT_ID_HEADER,
  EMPTY_MAPPING,
  FIXED_FIELDS,
  LINK_FIELDS,
  MEMO_APPEND,
  NEW_OPTION,
  NEW_PROPERTY,
  type ConvertedRevenueRow,
  type LeadCandidate,
  type LinkChoice,
  type LinkSuggestion,
  type RevenueCsvMapping,
  type StatusOption,
  buildImportRows,
  contractCompanyName,
  convertRevenueRows,
  effectiveLink,
  fieldTarget,
  guessRevenueMapping,
  isLegacyDealFile,
  linkTarget,
  mergeClients,
  newCustomerGroups,
  planTable,
  propertyTarget,
  suggestLinks,
  syncRevenueValues,
  withDetailStatus,
} from '../model/csvImport';

/** 원본 파일 한도. 쓰지 않는 열이 많아도 넉넉히 받는다. */
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const NONE = '';

interface Loaded {
  fileName: string;
  parsed: ParsedCsv;
}

interface Done {
  result: ImportManualContractsResult;
  leftOut: number;
  customers: number;
}

const readFile = async (file: File) => parseCsv(decodeCsv(await file.arrayBuffer()));

/**
 * 매출 CSV 가져오기. 행마다 직접 추가 계약 하나를 만든다. 흐름은 리드 가져오기와 같다(파일 → 열 짝짓기 → 값 짝짓기 → 미리보기
 * → 가져오기). 옛 세일즈 대시보드의 딜 내보내기면 프리셋으로 짝을 채우고(옛 상태는 계약 상태로 바꾸고 원래 값은 `세부 상태`
 * 속성에 남긴다), `client_id` 가 있으면 옛 고객 파일을 함께 올려 회사명·담당자·이메일을 채울 수 있다.
 *
 * 행마다 붙일 리드·고객사 행을 회사명과 이메일로 찾아 제안하고, 못 찾은 행은 기존 행을 고르거나 새 고객사로 만들거나 연결 없이
 * 파일의 회사명으로 둔다. 값 오류가 있거나 회사명을 정할 수 없는 행은 빼고 보낸다.
 *
 * 가져오기 순서: 새 속성·선택지를 표 문서에 저장 → 새 고객사를 회사마다 하나 만들기 → 가져오기 API. 앞 단계가 끝나면 매핑과
 * 연결을 만든 것으로 바꿔 두어, 뒤 단계가 실패해 다시 눌러도 같은 속성·고객사를 또 만들지 않는다.
 */
export function RevenueCsvImportModal({
  editor,
  statuses,
  onClose,
}: {
  editor: TableDocumentEditor;
  statuses: readonly StatusOption[];
  onClose: () => void;
}) {
  const [deals, setDeals] = useState<Loaded | null>(null);
  const [clients, setClients] = useState<{ fileName: string; parsed: ParsedCsv } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<RevenueCsvMapping>(EMPTY_MAPPING);
  const [choices, setChoices] = useState<Record<number, LinkChoice>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [sentIndexes, setSentIndexes] = useState<number[]>([]);
  const [done, setDone] = useState<Done | null>(null);
  const createLead = useCreateSalesLead();
  const importRows = useImportManualContracts();
  const leads = useAllSalesLeads(deals !== null);
  const { table } = editor;
  const thisYear = new Date().getFullYear();

  const merged = useMemo(() => {
    if (!deals) return null;
    return clients
      ? mergeClients(deals.parsed, clients.parsed)
      : { parsed: deals.parsed, matched: 0 };
  }, [deals, clients]);

  const applyMapping = (parsed: ParsedCsv, next: RevenueCsvMapping) =>
    setMapping({ ...next, values: syncRevenueValues(parsed, next, table, statuses) });

  const start = (parsed: ParsedCsv) =>
    applyMapping(parsed, guessRevenueMapping(parsed.headers, table));

  const pickDeals = async (file: File | null) => {
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_SOURCE_BYTES) {
      setFileError('5MB 이하 파일만 올릴 수 있어요.');
      return;
    }
    const read = await readFile(file);
    const parsed = isLegacyDealFile(read.headers) ? withDetailStatus(read) : read;
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setFileError('첫 줄에 열 이름이 있고 그 아래에 한 행 이상 있는 CSV 를 올려 주세요.');
      return;
    }
    if (parsed.rows.length > MAX_MANUAL_CONTRACTS_PER_IMPORT) {
      setFileError(
        `한 번에 ${formatCount(MAX_MANUAL_CONTRACTS_PER_IMPORT)}행까지 가져올 수 있어요. 지금 ${formatCount(parsed.rows.length)}행입니다.`,
      );
      return;
    }
    setDeals({ fileName: file.name, parsed });
    setClients(null);
    setChoices({});
    start(parsed);
  };

  const pickClients = async (file: File | null) => {
    setFileError(null);
    if (!file || !deals) return;
    const parsed = await readFile(file);
    if (!parsed.headers.includes('id') || !parsed.headers.includes('name')) {
      setFileError('옛 고객 파일에는 id 와 name 열이 있어야 해요.');
      return;
    }
    setClients({ fileName: file.name, parsed });
    setChoices({});
    // 붙인 열까지 다시 짝짓는다. 운영자가 고친 짝은 프리셋으로 돌아간다.
    start(mergeClients(deals.parsed, parsed).parsed);
  };

  /*
   * 미리보기와 가져오기가 같은 결과를 쓰도록 표 문서 계획(새 속성·선택지)을 먼저 하고 그 매핑으로 바꾼다. 새 id 는 화면에만
   * 쓰이고, 가져올 때 다시 계획한 것을 저장한다.
   */
  const plan = useMemo(() => planTable(table, mapping), [table, mapping]);
  const converted = useMemo(
    () =>
      merged ? convertRevenueRows(merged.parsed, plan.mapping, plan.table, statuses, thisYear) : [],
    [merged, plan, statuses, thisYear],
  );
  const candidates: LeadCandidate[] = useMemo(() => leads.data ?? [], [leads.data]);
  const leadCompany = useMemo(() => {
    const byId = new Map(candidates.map((lead) => [lead.id, lead.companyName]));
    return (salesLeadId: number) => byId.get(salesLeadId);
  }, [candidates]);
  const suggestions = useMemo(
    () =>
      suggestLinks(
        converted.map((row) => row.link),
        candidates,
      ),
    [converted, candidates],
  );
  const links = converted.map((row, position) =>
    effectiveLink(suggestions[position], choices[row.index]),
  );

  const runImport = async () => {
    if (!merged) return;
    setError(null);
    try {
      setRunning('속성 저장 중');
      const next = planTable(table, mapping);
      if (next.changed) await editor.saveTable(next.table);
      setMapping(next.mapping);
      const rows = convertRevenueRows(merged.parsed, next.mapping, next.table, statuses, thisYear);
      const groups = newCustomerGroups(rows, links);
      const created = new Map<string, number>();
      for (const [position, group] of groups.entries()) {
        setRunning(`고객사 만드는 중 ${position + 1}/${groups.length}`);
        const lead = await createLead.mutateAsync({
          companyName: group.companyName,
          name: group.name,
          ...(group.title ? { title: group.title } : {}),
          ...(group.email ? { email: group.email } : {}),
          kind: 'CUSTOMER',
          additionalContacts: [],
        });
        if (!lead) throw new Error('고객사를 만들지 못했습니다.');
        created.set(group.key, lead.id);
        const salesLeadId = lead.id;
        setChoices((current) => ({
          ...current,
          ...Object.fromEntries(
            group.rowIndexes.map((index) => [index, { type: 'lead', salesLeadId } as LinkChoice]),
          ),
        }));
      }
      setRunning('가져오는 중');
      const built = buildImportRows(rows, links, created, leadCompany);
      setSentIndexes(built.sourceIndexes);
      const result = await importRows.mutateAsync(built.rows);
      setDone({ result, leftOut: rows.length - built.rows.length, customers: groups.length });
    } catch (cause) {
      setError(cause);
    } finally {
      setRunning(null);
    }
  };

  return (
    <Modal
      open
      title="매출 CSV 가져오기"
      description={deals ? `${deals.fileName} · ${deals.parsed.rows.length}행` : undefined}
      onClose={running ? () => undefined : onClose}
      className="w-[min(72rem,calc(100vw-var(--assistant-width,0px)-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto"
    >
      {done ? (
        <div className="flex flex-col gap-4">
          <Callout tone="success">
            <p>
              만든 계약 {done.result.createdCount}건 · 건너뛴 {done.result.skippedCount}건
              {done.leftOut > 0 ? ` · 빼고 보낸 ${done.leftOut}행` : ''}
              {done.customers > 0 ? ` · 새 고객사 ${done.customers}곳` : ''}
            </p>
            {done.result.skippedCount > 0 ? (
              <p className="text-xs">건너뛴 행은 옛 딜 id 가 이미 있는 계약이에요.</p>
            ) : null}
          </Callout>
          <div className="flex justify-end">
            <Button onClick={onClose}>닫기</Button>
          </div>
        </div>
      ) : deals && merged ? (
        <div className="flex flex-col gap-5">
          {deals.parsed.headers.includes(CLIENT_ID_HEADER) ? (
            <ClientsFileStep
              clients={clients}
              matched={merged.matched}
              total={deals.parsed.rows.length}
              onPick={(file) => void pickClients(file)}
            />
          ) : null}
          {isLegacyDealFile(deals.parsed.headers) ? (
            <p className="text-xs text-gray-500">
              옛 세일즈 대시보드 딜 파일이라 짝을 미리 채웠어요. 상태는 계약 상태로 바꾸고 원래 값은
              `세부 상태` 에 남겨요. 이름이 빈 행은 `유형 분기` 로 채워요.
            </p>
          ) : null}
          <ColumnStep
            parsed={merged.parsed}
            mapping={mapping}
            table={table}
            onChange={(next) => applyMapping(merged.parsed, next)}
          />
          <ValueStep
            mapping={mapping}
            table={table}
            statuses={statuses}
            onChange={(header, rawValue, option) =>
              setMapping({
                ...mapping,
                values: {
                  ...mapping.values,
                  [header]: { ...mapping.values[header], [rawValue]: option },
                },
              })
            }
          />
          <PreviewStep
            rows={converted}
            suggestions={suggestions}
            links={links}
            leads={candidates}
            leadsPending={leads.isPending}
            onChoose={(index, choice) =>
              setChoices((current) => {
                const next = { ...current };
                if (choice) next[index] = choice;
                else delete next[index];
                return next;
              })
            }
          />
          {error ? (
            <Callout tone="error" className="whitespace-pre-wrap">
              {rowNumbered(serverErrorMessage(error), sentIndexes) ??
                (error instanceof Error ? error.message : '가져오지 못했습니다.')}
            </Callout>
          ) : null}
          <ImportButtons
            rows={converted}
            links={links}
            leadCompany={leadCompany}
            running={running}
            onBack={() => {
              setDeals(null);
              setClients(null);
              setMapping(EMPTY_MAPPING);
              setChoices({});
              setError(null);
            }}
            onClose={onClose}
            onImport={() => void runImport()}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-gray-600">
            가진 CSV 를 그대로 올리세요. 행마다 직접 추가 계약을 만들어요. 열 이름을 보고 계약 칸에
            짝지어 드려요. 엑셀에서 CSV 로 저장한 파일도 됩니다. 옛 세일즈 대시보드에서 내보낸 딜
            파일이면 짝을 미리 채워요.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="매출 CSV 파일"
            disabled={statuses.length === 0}
            onChange={(event) => void pickDeals(event.target.files?.[0] ?? null)}
            className="text-sm text-gray-700 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold"
          />
          {fileError ? <Callout tone="error">{fileError}</Callout> : null}
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              취소
            </Button>
          </div>
        </div>
      )}
      {deals && fileError ? <Callout tone="error">{fileError}</Callout> : null}
    </Modal>
  );
}

/** 서버 오류의 `rows[i]` 는 보낸 행 순서다. 원본 파일의 행 번호(헤더가 1행)로 바꾼다. */
function rowNumbered(message: string | undefined, sentIndexes: readonly number[]) {
  return message?.replace(/rows\[(\d+)\]/g, (_, at: string) => {
    const index = sentIndexes[Number(at)];
    return index === undefined ? `rows[${at}]` : `${index + 2}행`;
  });
}

function ClientsFileStep({
  clients,
  matched,
  total,
  onPick,
}: {
  clients: { fileName: string } | null;
  matched: number;
  total: number;
  onPick: (file: File | null) => void;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3">
      <h3 className="text-sm font-bold text-gray-900">옛 고객 파일 함께 올리기</h3>
      <p className="text-xs text-gray-500">
        이 파일에는 회사명 대신 `client_id` 가 있어요. 옛 대시보드의 고객 파일을 올리면
        회사명·담당자· 이메일을 채워 연결할 리드·고객사를 찾아요.
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        aria-label="옛 고객 CSV 파일"
        onChange={(event) => onPick(event.target.files?.[0] ?? null)}
        className="text-sm text-gray-700 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold"
      />
      {clients ? (
        <p className="text-xs text-gray-700">
          {clients.fileName} · {total}행 중 {matched}행의 고객을 찾았어요.
        </p>
      ) : null}
    </section>
  );
}

const TYPE_OPTIONS = PROPERTY_TYPES.map((option) => ({ value: option.value, label: option.label }));

function ColumnStep({
  parsed,
  mapping,
  table,
  onChange,
}: {
  parsed: ParsedCsv;
  mapping: RevenueCsvMapping;
  table: SalesTable;
  onChange: (next: RevenueCsvMapping) => void;
}) {
  const targetOptions = [
    { value: NONE, label: '가져오지 않음' },
    ...FIXED_FIELDS.map((field) => ({ value: fieldTarget(field.key), label: field.label })),
    ...LINK_FIELDS.map((field) => ({
      value: linkTarget(field.key),
      label: `연결용: ${field.label}`,
    })),
    ...table.properties.map((property) => ({
      value: propertyTarget(property.id),
      label: `속성: ${property.name}`,
    })),
    { value: NEW_PROPERTY, label: '새 속성으로' },
    { value: MEMO_APPEND, label: '메모 끝에 덧붙이기' },
  ];

  const change = (header: string, target: string | null) => {
    const columns = { ...mapping.columns };
    // 한 칸에는 원본 열 하나만. 새 속성과 메모 덧붙이기는 여러 열이 같이 고른다.
    if (target && target !== NEW_PROPERTY && target !== MEMO_APPEND) {
      for (const [other, value] of Object.entries(columns)) {
        if (value === target) columns[other] = null;
      }
    }
    columns[header] = target;
    const newProperties = { ...mapping.newProperties };
    if (target === NEW_PROPERTY) newProperties[header] ??= { name: header, type: 'SELECT' };
    else delete newProperties[header];
    onChange({ ...mapping, columns, newProperties });
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-bold text-gray-900">열 짝짓기</h3>
      <div className="overflow-hidden rounded-lg border border-gray-200">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2 font-semibold">원본 열</th>
              <th className="px-3 py-2 font-semibold">예시 값</th>
              <th className="w-[26rem] px-3 py-2 font-semibold">가져올 곳</th>
            </tr>
          </thead>
          <tbody>
            {parsed.headers.map((header, index) => {
              const sample = parsed.rows.find((row) => (row[index] ?? '').trim())?.[index] ?? '';
              const target = mapping.columns[header] ?? null;
              const spec = mapping.newProperties[header];
              return (
                <tr key={header} className="border-t border-gray-100">
                  <td className="px-3 py-1.5 font-medium text-gray-900">{header}</td>
                  <td className="max-w-64 truncate px-3 py-1.5 text-gray-500" title={sample}>
                    {sample || '-'}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex gap-2">
                      <Select
                        aria-label={`${header} 가져올 곳`}
                        className="h-9 flex-1 text-sm"
                        value={target ?? NONE}
                        onChange={(event) => change(header, event.target.value || null)}
                        options={targetOptions}
                      />
                      {target === NEW_PROPERTY && spec ? (
                        <>
                          <Input
                            aria-label={`${header} 새 속성 이름`}
                            className="h-9 w-28 text-sm"
                            value={spec.name}
                            maxLength={50}
                            onChange={(event) =>
                              onChange({
                                ...mapping,
                                newProperties: {
                                  ...mapping.newProperties,
                                  [header]: { ...spec, name: event.target.value },
                                },
                              })
                            }
                          />
                          <Select
                            aria-label={`${header} 새 속성 타입`}
                            className="h-9 w-28 text-sm"
                            value={spec.type}
                            onChange={(event) =>
                              onChange({
                                ...mapping,
                                newProperties: {
                                  ...mapping.newProperties,
                                  [header]: { ...spec, type: event.target.value as PropertyType },
                                },
                              })
                            }
                            options={TYPE_OPTIONS}
                          />
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ValueStep({
  mapping,
  table,
  statuses,
  onChange,
}: {
  mapping: RevenueCsvMapping;
  table: SalesTable;
  statuses: readonly StatusOption[];
  onChange: (header: string, rawValue: string, option: string | null) => void;
}) {
  const entries = Object.entries(mapping.values).filter(([, map]) => Object.keys(map).length > 0);
  if (entries.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-bold text-gray-900">값 짝짓기</h3>
      <p className="text-xs text-gray-500">
        선택 속성에 없는 값은 가져올 때 그 이름으로 선택지를 만들어요.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {entries.map(([header, map]) => {
          const target = mapping.columns[header];
          const isStatus = target === fieldTarget('status');
          const property = target?.startsWith('prop:')
            ? table.properties.find((item) => propertyTarget(item.id) === target)
            : undefined;
          const options = isStatus
            ? [
                { value: NONE, label: '고르지 않음 (그 행은 뺌)' },
                ...statuses.map((option) => ({ value: option.id, label: option.name })),
              ]
            : [
                { value: NEW_OPTION, label: '새 선택지로 만들기' },
                ...(property?.options ?? []).map((option) => ({
                  value: option.id,
                  label: option.name,
                })),
              ];
          const title = isStatus
            ? '상태'
            : (property?.name ?? mapping.newProperties[header]?.name ?? header);
          return (
            <div key={header} className="rounded-lg border border-gray-200 p-3">
              <p className="pb-2 text-xs font-semibold text-gray-500">
                {header} → {title}
              </p>
              <ul className="flex flex-col gap-1.5">
                {Object.entries(map).map(([rawValue, option]) => (
                  <li key={rawValue} className="flex items-center gap-2 text-sm">
                    <span className="w-32 truncate text-gray-900" title={rawValue}>
                      {rawValue}
                    </span>
                    <span aria-hidden className="text-gray-400">
                      →
                    </span>
                    <Select
                      aria-label={`${header} ${rawValue}`}
                      className={cn('h-8 flex-1 text-sm', !option && 'border-orange-300')}
                      value={option ?? NONE}
                      onChange={(event) => onChange(header, rawValue, event.target.value || null)}
                      options={options}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const LINK_STATE_LABEL = { FOUND: '찾음', SUGGESTED: '제안', NOT_FOUND: '못 찾음' } as const;

function PreviewStep({
  rows,
  suggestions,
  links,
  leads,
  leadsPending,
  onChoose,
}: {
  rows: ConvertedRevenueRow[];
  suggestions: LinkSuggestion[];
  links: LinkChoice[];
  leads: readonly LeadCandidate[];
  leadsPending: boolean;
  onChoose: (index: number, choice: LinkChoice | null) => void;
}) {
  const [onlyProblems, setOnlyProblems] = useState(false);
  const leadById = useMemo(() => new Map(leads.map((lead) => [lead.id, lead])), [leads]);
  const count = (state: string) => suggestions.filter((item) => item.state === state).length;
  const newCompanies = new Set(
    rows.flatMap((row, position) =>
      links[position]?.type === 'new' && row.link.companyName
        ? [normalizeCompanyName(row.link.companyName)]
        : [],
    ),
  ).size;
  const unlinkedNotFound = rows.flatMap((row, position) =>
    links[position]?.type === 'none' && row.link.companyName ? [row.index] : [],
  );
  const visible = rows
    .map((row, position) => ({ row, position }))
    .filter(
      ({ row, position }) =>
        !onlyProblems ||
        row.errors.length > 0 ||
        links[position]?.type !== 'lead' ||
        suggestions[position]?.state !== 'FOUND',
    );

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-sm font-bold text-gray-900">
          미리보기{' '}
          <span className="font-normal text-gray-500">
            {rows.length}행 · 찾음 {count('FOUND')} · 제안 {count('SUGGESTED')} · 못 찾음{' '}
            {count('NOT_FOUND')}
            {newCompanies > 0 ? ` · 새 고객사 ${newCompanies}곳` : ''}
            {leadsPending ? ' · 리드·고객사 읽는 중' : ''}
          </span>
        </h3>
        <label className="flex items-center gap-1.5 text-xs text-gray-700">
          <input
            type="checkbox"
            checked={onlyProblems}
            onChange={(event) => setOnlyProblems(event.target.checked)}
          />
          확인할 행만
        </label>
        {unlinkedNotFound.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              for (const index of unlinkedNotFound) onChoose(index, { type: 'new' });
            }}
          >
            연결 없는 {unlinkedNotFound.length}행 모두 새 고객사로
          </Button>
        ) : null}
      </div>
      <div className="max-h-[28rem] overflow-auto rounded-lg border border-gray-200">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-gray-50 text-left text-gray-500">
            <tr>
              {['행', '연결', '회사(파일)', '이름', '금액', '상태', '기간', '확인할 것'].map(
                (label) => (
                  <th key={label} className="px-2.5 py-2 font-semibold whitespace-nowrap">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map(({ row, position }) => (
              <tr
                key={row.index}
                className={cn(
                  'border-t border-gray-100',
                  (row.errors.length > 0 ||
                    (links[position]?.type === 'none' && !row.link.companyName)) &&
                    'bg-orange-50',
                )}
              >
                <td className="px-2.5 py-1.5 text-gray-500">{row.index + 2}</td>
                <td className="px-2.5 py-1.5">
                  <LinkCell
                    row={row}
                    suggestion={suggestions[position]}
                    link={links[position] ?? { type: 'none' }}
                    leadById={leadById}
                    leads={leads}
                    onChoose={(choice) => onChoose(row.index, choice)}
                  />
                </td>
                <td className="max-w-40 truncate px-2.5 py-1.5" title={row.link.companyName}>
                  {row.link.companyName || <span className="text-gray-300">-</span>}
                </td>
                <td
                  className="max-w-48 truncate px-2.5 py-1.5 text-gray-900"
                  title={row.row.recruitmentTitle}
                >
                  {row.row.recruitmentTitle}
                </td>
                <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                  {formatCount(row.row.paymentAmount)}
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap">
                  {contractStatusName(row.row.status)}
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap text-gray-500">
                  {row.row.periodStartDate ?? '-'} ~ {row.row.periodEndDate ?? '-'}
                </td>
                <td className="px-2.5 py-1.5 text-orange-700">
                  {[
                    ...row.errors,
                    ...(links[position]?.type === 'none'
                      ? [row.link.companyName ? '연결 없이 파일 회사명으로' : '회사명이 없어 뺌']
                      : []),
                    ...(links[position]?.type === 'new' && !row.link.companyName
                      ? ['회사명이 없어 새 고객사를 만들 수 없음']
                      : []),
                  ].join(', ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LinkCell({
  row,
  suggestion,
  link,
  leadById,
  leads,
  onChoose,
}: {
  row: ConvertedRevenueRow;
  suggestion: LinkSuggestion | undefined;
  link: LinkChoice;
  leadById: ReadonlyMap<number, LeadCandidate>;
  leads: readonly LeadCandidate[];
  onChoose: (choice: LinkChoice | null) => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const lead = link.type === 'lead' ? leadById.get(link.salesLeadId) : undefined;
  const chosen = link.type === 'lead' && link.salesLeadId !== suggestion?.salesLeadId;
  const found = useMemo(() => {
    const key = keyword.trim().toLowerCase();
    if (!key) return [];
    const company = normalizeCompanyName(key);
    return leads
      .filter(
        (item) =>
          (company && normalizeCompanyName(item.companyName).includes(company)) ||
          (item.name ?? '').toLowerCase().includes(key) ||
          (item.email ?? '').toLowerCase().includes(key),
      )
      .slice(0, 8);
  }, [keyword, leads]);

  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap">
      {link.type === 'new' ? (
        <Badge tone="main">새 고객사</Badge>
      ) : link.type === 'none' ? (
        <Badge tone="urgent">{suggestion?.state === 'NOT_FOUND' ? '못 찾음' : '연결 안 함'}</Badge>
      ) : (
        <>
          <Badge tone={chosen || suggestion?.state === 'FOUND' ? 'success' : 'neutral'}>
            {chosen ? '고름' : LINK_STATE_LABEL[suggestion?.state ?? 'FOUND']}
          </Badge>
          <span className="max-w-40 truncate text-gray-900" title={lead ? leadLabel(lead) : ''}>
            {lead ? leadLabel(lead) : `#${link.salesLeadId}`}
          </span>
        </>
      )}
      <button
        ref={anchor}
        type="button"
        className="text-blue-500 underline"
        onClick={() => {
          setKeyword(row.link.companyName);
          setOpen(true);
        }}
      >
        바꾸기
      </button>
      {open ? (
        <Popover anchor={anchor} onClose={() => setOpen(false)} className="w-80 p-3">
          <div className="flex flex-col gap-2 text-sm">
            <Input
              aria-label="리드·고객사 찾기"
              className="h-9 text-sm"
              placeholder="회사명·이름·이메일"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              autoFocus
            />
            <ul className="flex max-h-56 flex-col overflow-y-auto">
              {found.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="w-full rounded px-2 py-1.5 text-left hover:bg-gray-50"
                    onClick={() => {
                      onChoose({ type: 'lead', salesLeadId: item.id });
                      setOpen(false);
                    }}
                  >
                    <span className="text-gray-900">{leadLabel(item)}</span>
                    {item.email ? (
                      <span className="block text-xs text-gray-500">{item.email}</span>
                    ) : null}
                  </button>
                </li>
              ))}
              {keyword.trim() && found.length === 0 ? (
                <li className="px-2 py-1.5 text-xs text-gray-500">맞는 행이 없어요.</li>
              ) : null}
            </ul>
            <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!row.link.companyName}
                onClick={() => {
                  onChoose({ type: 'new' });
                  setOpen(false);
                }}
              >
                새 고객사로 만들기
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  onChoose(null);
                  setOpen(false);
                }}
              >
                제안대로
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  onChoose({ type: 'none' });
                  setOpen(false);
                }}
              >
                연결 안 함
              </Button>
            </div>
          </div>
        </Popover>
      ) : null}
    </div>
  );
}

const leadLabel = (lead: LeadCandidate) =>
  [lead.companyName, lead.name, lead.kind === 'CUSTOMER' ? '고객사' : '리드']
    .filter(Boolean)
    .join(' · ');

function ImportButtons({
  rows,
  links,
  leadCompany,
  running,
  onBack,
  onClose,
  onImport,
}: {
  rows: ConvertedRevenueRow[];
  links: LinkChoice[];
  leadCompany: (salesLeadId: number) => string | undefined;
  running: string | null;
  onBack: () => void;
  onClose: () => void;
  onImport: () => void;
}) {
  const ready = rows.filter((row, position) => {
    if (row.errors.length > 0) return false;
    const link = links[position];
    const salesLeadId = link?.type === 'lead' ? link.salesLeadId : null;
    return contractCompanyName(row, salesLeadId, leadCompany) !== '';
  }).length;
  const leftOut = rows.length - ready;
  return (
    <>
      {leftOut > 0 ? (
        <Callout tone="warning">
          값 오류가 있거나 회사명을 정할 수 없는 {leftOut}행은 빼고 {ready}행만 가져와요. 연결은
          미리보기의 `바꾸기` 에서 고르세요.
        </Callout>
      ) : null}
      <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" disabled={running !== null} onClick={onBack}>
          다른 파일 고르기
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={running !== null} onClick={onClose}>
            취소
          </Button>
          <Button type="button" disabled={ready === 0 || running !== null} onClick={onImport}>
            {running ??
              (leftOut > 0 ? `${leftOut}행 빼고 ${ready}행 가져오기` : `${ready}행 가져오기`)}
          </Button>
        </div>
      </div>
    </>
  );
}
