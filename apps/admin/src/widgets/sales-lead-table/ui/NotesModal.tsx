import { Callout, Modal } from '@ogonggo/ui';
import { useSalesLeadDetail } from '@/entities/sales-lead/api/useSalesLeads';
import { TimelineNotes } from '@/widgets/sales-timeline';

/**
 * 목록 표의 최근 상황·다음 예정 칸을 누르면 뜨는 타임라인(2026-12-08 사용자). 두 칸은 타임라인 메모에서 계산되는 값이라 칸에서
 * 바로 고치지 않고, 상세 모달의 타임라인과 같은 위젯으로 메모를 더하고 고치고 지운다. 저장하면 보드를 다시 읽어 칸이 바뀐다.
 */
export function NotesModal({
  salesLeadId,
  title,
  onClose,
}: {
  salesLeadId: number;
  title: string;
  onClose: () => void;
}) {
  const { data: lead, isPending, isError } = useSalesLeadDetail(salesLeadId);
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      className="max-h-[calc(100vh-2rem)] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto"
    >
      {isPending ? (
        <p className="text-sm text-gray-500">불러오는 중입니다.</p>
      ) : isError || !lead ? (
        <Callout tone="error">리드·고객사를 찾을 수 없습니다.</Callout>
      ) : (
        <TimelineNotes salesLeadId={salesLeadId} notes={lead.timelineNotes} />
      )}
    </Modal>
  );
}
