'use client';

import { useActionState } from 'react';
import { Button, Input } from '@ogonggo/ui';
import { syncActivities } from '../api/syncActivities';

/** 운영자가 수집을 직접 돌리는 폼. `needsKey` 가 거짓이면(개발 서버) 키 칸이 없다. */
export function ActivitySyncForm({ needsKey }: { needsKey: boolean }) {
  const [state, action, pending] = useActionState(syncActivities, null);

  return (
    <form action={action} className="flex w-full flex-col gap-3">
      {needsKey ? (
        <Input
          name="key"
          type="password"
          required
          placeholder="수집 키"
          aria-label="수집 키"
          autoComplete="off"
        />
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? '수집하는 중…' : '링커리어에서 가져오기'}
      </Button>
      <p role="status" className="min-h-5 text-sm text-gray-600">
        {state?.message}
      </p>
    </form>
  );
}
