import { useEffect, useState } from 'react';

/** 값이 `delayMs` 동안 바뀌지 않으면 그 값을 내보낸다. 입력할 때마다 서버를 부르지 않으려고 쓴다. */
export function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
