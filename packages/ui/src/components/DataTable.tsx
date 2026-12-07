import { type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface DataTableColumn<T> {
  /** React key 이자 컬럼 식별자. */
  key: string;
  /** 보통 글자. 머리줄에 이 페이지 전체 고르기 같은 칸을 둘 때 요소를 넘긴다. */
  header: ReactNode;
  /** 숫자 칸은 오른쪽으로 붙인다. */
  align?: 'left' | 'right';
  /** `w-40` 같은 Tailwind 폭 클래스. 비우면 내용에 맞춰 늘어난다. */
  width?: string;
  /** 이 칸의 `td` 에 더할 클래스. 칸 전체를 누를 면적으로 만들 때 `relative` 를 준다. */
  cellClassName?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  /** 행을 눌렀을 때. 넘기면 행에 커서와 호버 배경이 붙는다. */
  onRowClick?: (row: T) => void;
  /** 행마다 더할 클래스. 가장 최근 건처럼 한 줄만 배경으로 눈에 띄게 할 때 쓴다. */
  rowClassName?: (row: T) => string | undefined;
  /** 행이 없을 때 보여줄 문구. */
  emptyMessage?: string;
  isLoading?: boolean;
  /**
   * 열이 많은 표. 표를 내용 폭으로 두어(상자보다 좁으면 상자 폭) 상자 안에서 가로로 스크롤하고, 첫 열을 왼쪽에 고정해
   * 스크롤해도 어느 행인지 보이게 한다. 내용 폭이라 긴 글 칸은 쓰는 쪽이 폭을 정한 상자에 담아야 줄이 바뀐다.
   */
  wide?: boolean;
  className?: string;
}

/**
 * 고정 첫 열. 뒤로 지나가는 칸이 비치지 않게 배경을 채운다. 경계는 테두리 대신 그림자로 긋는다 — 접힌 테두리
 * (`border-collapse`)는 표가 그려서 고정 칸을 따라 움직이지 않는다.
 */
const STICKY_CELL = 'sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-gray-200)]';

/**
 * 운영 화면의 목록 표.
 *
 * 정렬·필터·페이지네이션을 안에 넣지 않는다. 그 상태는 URL 쿼리스트링에 있어야 하고
 * (PRD `.claude/tasks/memos/prd-admin-console.md` "라우팅"), 이 패키지는 라우터를 모른다.
 * 표는 받은 행을 그리기만 하고 조작은 쓰는 쪽이 한다.
 *
 * 행 클릭을 `onRowClick` 으로 받는다. 각 행을 링크로 감싸면 `next/link` 냐 `react-router` 냐를
 * 골라야 하는데, 이 패키지는 두 앱에서 함께 쓰여 그럴 수 없다.
 *
 * 로딩 중에도 헤더는 남긴다. 표가 통째로 사라졌다 나타나면 페이지를 넘길 때마다 화면이
 * 접혔다 펴진다.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowClassName,
  emptyMessage = '결과가 없습니다.',
  isLoading = false,
  wide = false,
  className,
}: DataTableProps<T>) {
  return (
    <div className={cn('overflow-x-auto rounded-lg border border-gray-200 bg-white', className)}>
      <table className={cn('text-sm', wide ? 'w-max min-w-full' : 'w-full')}>
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            {columns.map((column, index) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'px-4 py-3 font-medium text-gray-500',
                  column.align === 'right' ? 'text-right' : 'text-left',
                  column.width,
                  wide && 'whitespace-nowrap',
                  wide && index === 0 && cn(STICKY_CELL, 'bg-gray-50'),
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-gray-400">
                불러오는 중입니다.
              </td>
            </tr>
          ) : null}

          {!isLoading && rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-gray-400">
                {emptyMessage}
              </td>
            </tr>
          ) : null}

          {!isLoading &&
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'border-b border-gray-100 last:border-b-0',
                  onRowClick ? 'cursor-pointer hover:bg-gray-50' : undefined,
                  wide && 'group',
                  rowClassName?.(row),
                )}
              >
                {columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={cn(
                      'px-4 py-3 text-gray-900',
                      column.align === 'right'
                        ? 'text-right [font-variant-numeric:tabular-nums]'
                        : 'text-left',
                      // 고정 칸은 배경을 채워 행 호버 배경이 닿지 않으므로 같은 배경을 따로 준다.
                      wide &&
                        index === 0 &&
                        cn(STICKY_CELL, 'bg-white', onRowClick && 'group-hover:bg-gray-50'),
                      column.cellClassName,
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
