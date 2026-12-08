import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@ogonggo/ui';

/**
 * 버튼 아래에 뜨는 작은 창. 표는 가로로 스크롤하는 상자 안에 있어서 그 안에 그리면 잘린다. 그래서 `body` 에 띄우고 기준
 * 요소의 화면 위치에 고정한다. 바깥을 누르거나 Esc 를 누르면 닫히고, 화면이 스크롤되면 위치가 어긋나므로 닫는다.
 *
 * Esc 는 여기서 멈춘다. 위로 올리면 보드 위의 상세 모달 같은 다른 창까지 닫힌다.
 */
export function Popover({
  anchor,
  onClose,
  children,
  className,
}: {
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const width = panel.current?.offsetWidth ?? 0;
    setPosition({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
    });
  }, [anchor]);

  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || anchor.current?.contains(target)) return;
      onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    const closeOnScroll = (event: Event) => {
      if (panel.current?.contains(event.target as Node)) return;
      onClose();
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape, true);
    window.addEventListener('scroll', closeOnScroll, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape, true);
      window.removeEventListener('scroll', closeOnScroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      style={position ?? { top: -9999, left: -9999 }}
      className={cn(
        'fixed z-50 max-h-[70vh] overflow-y-auto rounded-lg border border-gray-200 bg-white p-2 text-sm shadow-lg',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}

/** 창 안의 한 줄 버튼. */
export function MenuButton({
  onClick,
  children,
  tone = 'default',
  disabled,
}: {
  onClick: () => void;
  children: ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-gray-100 disabled:opacity-40',
        tone === 'danger' ? 'text-red-600' : 'text-gray-800',
      )}
    >
      {children}
    </button>
  );
}
