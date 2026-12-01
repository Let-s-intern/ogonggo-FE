'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * 공고 상세의 `원문 우선보기` 스위치 값(2026-12-01 PRD F5, 서비스 의견 ID25).
 *
 * 이 브라우저의 취향이라 `localStorage` 에 둔다(시안 v3 "로컬 캐시 저장"). 계정에 묶지 않으므로 로그인과 상관없이
 * 쓰고, 다른 기기에는 따라가지 않는다. 켜짐이면 `'1'`, 꺼짐이면 키를 지운다 — 꺼짐이 기본이라 저장할 것이 없다.
 *
 * **기능 플래그를 두지 않는다(사용자 결정).** 서버 데이터에 기대지 않아 데이터 때문에 깨질 일이 없고, 기본이 꺼짐이라
 * 켠 사람만 바뀐다. 플래그를 두면 플래그를 브라우저에서 늦게 읽는 동안(읽기 전은 꺼짐) 켠 사람에게도 분석 탭이 먼저
 * 보였다가 원문으로 넘어가는 깜빡임이 생긴다. 되돌려야 하면 배포로 되돌린다.
 *
 * `useSyncExternalStore` 로 읽는다. 서버 렌더와 하이드레이션 첫 렌더는 `getServerSnapshot`(꺼짐)을 써서 서버 HTML 과
 * 어긋나지 않고, 그 직후 저장값으로 다시 그린다 — 켠 사람은 첫 화면에서 아주 짧게 분석 탭이 보일 수 있다(PRD Q6, 수용).
 * 같은 탭의 다른 상세 탭 묶음(페이지와 모달)이 함께 바뀌도록 값을 바꿀 때 직접 알린다. 다른 브라우저 탭은 `storage` 이벤트로 따라온다.
 */

const STORAGE_KEY = 'ogonggo.web.jobDetailOriginalFirst';

const listeners = new Set<() => void>();

/** 사파리 비공개 창처럼 저장소를 못 쓰면 꺼짐으로 본다. 오류를 화면까지 올리지 않는다. */
function read(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function write(value: boolean): void {
  try {
    if (value) {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // 저장하지 못해도 이번 화면에서는 아래 알림으로 바뀐다. 다음 방문에는 꺼짐으로 돌아간다.
  }
}

/** 저장에 실패한 환경에서도 이번 화면 안에서는 스위치가 먹도록 메모리에 같이 든다. */
let memoryOverride: boolean | null = null;

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      memoryOverride = null;
      onChange();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

const getSnapshot = () => memoryOverride ?? read();
const getServerSnapshot = () => false;

/** `[켜짐 여부, 바꾸기]`. 바꾸면 저장하고 이 화면의 모든 상세 탭 묶음에 바로 알린다. */
export function useOriginalFirst(): [boolean, (value: boolean) => void] {
  const originalFirst = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setOriginalFirst = useCallback((value: boolean) => {
    write(value);
    memoryOverride = value;
    listeners.forEach((listener) => listener());
  }, []);
  return [originalFirst, setOriginalFirst];
}
