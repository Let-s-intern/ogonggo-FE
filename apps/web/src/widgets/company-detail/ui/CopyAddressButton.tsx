'use client';

import { useState } from 'react';

/** 주소를 클립보드에 넣는다. 넣은 직후 2초 동안 글자가 `복사했어요` 로 바뀐다. 실패하면 글자를 바꾸지 않는다. */
export function CopyAddressButton({ address, className }: { address: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(address);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? '복사했어요' : '주소 복사'}
    </button>
  );
}
