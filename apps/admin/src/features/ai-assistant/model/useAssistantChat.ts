import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { type AssistantApiMessage, callAssistant } from '@/shared/api/assistant';
import { fitRequestSize, imageParts } from './images';
import {
  ASK_USER_TOOL,
  compactReviewedResults,
  describeToolCall,
  parseAskUser,
  runTool,
  viewSourceImages,
} from './tools';

/** 채팅 창에 그리는 줄. 모델과 주고받는 메시지와 따로 둔다 — 도구 결과는 사람에게 보일 글이 아니다. */
export type ChatLine =
  /** `images` 는 함께 보낸 그림(줄인 data URI). 대화는 메모리에만 있어 저장소 용량을 쓰지 않는다. */
  | { kind: 'user'; text: string; images?: string[] }
  | { kind: 'assistant'; text: string }
  /** 도구를 부른 사실. "공고 검색: 마케팅" 같은 한 줄이다. 원문 이미지를 봤으면 모델이 본 그림을 함께 보인다. */
  | { kind: 'activity'; text: string; images?: string[] }
  /** 비서가 되물은 질문(`ask_user`)과 고를 답. 답 버튼을 누르거나 입력창에 적은 글이 다음 질문으로 간다. */
  | { kind: 'question'; text: string; options: string[] };

/**
 * 한 질문에 도구를 부르고 다시 묻는 왕복의 최대 횟수. 모델이 같은 도구를 되풀이할 때 끊는다.
 *
 * 오늘 공고를 한꺼번에 검수하면 왕복 한 번에 검수 자료를 `MAX_REVIEWS_PER_ROUND` 건씩 읽어, 30건이면 목록·마지막
 * 판정·화면 이동을 더해 13번쯤 왕복한다. 6 이던 것을 넉넉히 올렸다(2026-11-05). 왕복마다 따로 요청이라 서버 함수의
 * 실행 시간과는 상관없다. 넘으면 멈추고 "이어서 해줘" 로 잇는다.
 */
const MAX_TOOL_ROUNDS = 40;

/**
 * 왕복 한 번에 실행하는 `get_job_review` 의 최대 건수. 한 건이 2만 자 가까이라 한꺼번에 부르면 다음 요청이 모델의
 * 입력 상한을 넘는다. 넘친 호출은 실행하지 않고 다음 차례에 부르라고 돌려준다.
 */
const MAX_REVIEWS_PER_ROUND = 3;

function parseArguments(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * 비서와의 대화. 질문을 보내고, 모델이 도구를 부르면 실행해 결과를 붙여 다시 묻기를 답이 나올 때까지
 * 되풀이한다. 모델이 되묻기(`ask_user`)를 부르면 그 차례의 도구는 실행하지 않고 질문 줄을 그린 뒤 끝낸다 — 도구 호출마다 짝이
 * 되는 결과를 붙여 두어, 사용자의 답이 다음 user 메시지로 그대로 이어진다. 대화는 레이아웃이 살아 있는 동안(화면을 옮겨도) 남고, 새로고침하면 사라진다. 저장소에 두지 않아
 * 이미지가 쌓여도 저장소 용량과 상관없다. 요청마다 실리는 크기는 `fitRequestSize` 가 맞춘다.
 */
export function useAssistantChat() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const messagesRef = useRef<AssistantApiMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  // 도구가 화면을 옮기면 그 뒤 호출의 "현재 화면" 도 바뀌어야 한다. 렌더를 기다리지 않고 바로 고친다.
  const pathRef = useRef(location.pathname + location.search);

  useEffect(() => {
    pathRef.current = location.pathname + location.search;
  }, [location]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    /** `images` 는 `imageToDataUrls` 로 줄인 data URI 다. 글 없이 이미지만 보내도 된다. */
    async (question: string, images: string[] = []) => {
      const trimmed = question.trim();
      if ((!trimmed && images.length === 0) || isBusy) {
        return;
      }
      setLines((current) => [
        ...current,
        { kind: 'user', text: trimmed, ...(images.length > 0 ? { images } : {}) },
      ]);
      setError('');
      setIsBusy(true);
      const controller = new AbortController();
      abortRef.current = controller;

      const messages: AssistantApiMessage[] = [
        ...messagesRef.current,
        images.length > 0
          ? {
              role: 'user',
              content: [
                { type: 'text', text: trimmed || '이 이미지를 봐 주세요.' },
                ...imageParts(images),
              ],
            }
          : { role: 'user', content: trimmed },
      ];
      const context = {
        navigate: (path: string) => {
          pathRef.current = path;
          navigate(path);
        },
        currentPath: () => pathRef.current,
        queryClient,
      };

      try {
        for (let round = 0; ; round += 1) {
          const reply = await callAssistant(
            fitRequestSize(compactReviewedResults(messages)),
            pathRef.current,
            controller.signal,
          );
          messages.push({
            role: 'assistant',
            content: reply.content,
            tool_calls: reply.tool_calls,
          });

          if (!reply.tool_calls?.length) {
            setLines((current) => [...current, { kind: 'assistant', text: reply.content ?? '' }]);
            break;
          }
          if (round >= MAX_TOOL_ROUNDS) {
            // 부르려던 도구에도 결과를 붙인다. 짝이 빠진 도구 호출이 남으면 다음 질문이 거절된다.
            for (const call of reply.tool_calls) {
              messages.push({
                role: 'tool',
                tool_call_id: call.id,
                content: '단계 상한에 걸려 실행하지 않았습니다.',
              });
            }
            setLines((current) => [
              ...current,
              {
                kind: 'assistant',
                text: '요청을 처리하는 단계가 너무 많아 멈췄습니다. 이어서 하려면 "이어서 해줘" 라고 보내 주세요.',
              },
            ]);
            break;
          }
          const ask = reply.tool_calls.find((call) => call.function.name === ASK_USER_TOOL);
          const asked = ask ? parseAskUser(parseArguments(ask.function.arguments)) : null;
          if (ask && asked) {
            for (const call of reply.tool_calls) {
              messages.push({
                role: 'tool',
                tool_call_id: call.id,
                content:
                  call === ask
                    ? '질문을 사용자에게 보였습니다. 답은 다음 사용자 메시지로 옵니다.'
                    : '사용자에게 되묻는 중이라 실행하지 않았습니다. 답을 받은 뒤 필요하면 다시 부르세요.',
              });
            }
            setLines((current) => [
              ...current,
              ...(reply.content?.trim()
                ? [{ kind: 'assistant' as const, text: reply.content.trim() }]
                : []),
              { kind: 'question', text: asked.question, options: asked.options },
            ]);
            break;
          }
          let reviews = 0;
          /**
           * 원문 이미지(`view_source_images`). 이미지는 user 메시지에만 실을 수 있고, 도구 결과는 도구 호출 바로 뒤에
           * 모두 와야 한다. 그래서 이 차례의 도구 결과를 다 붙인 뒤에 user 메시지로 붙인다.
           */
          const followUps: AssistantApiMessage[] = [];
          for (const call of reply.tool_calls) {
            const args = parseArguments(call.function.arguments);
            if (call.function.name === 'get_job_review' && ++reviews > MAX_REVIEWS_PER_ROUND) {
              messages.push({
                role: 'tool',
                tool_call_id: call.id,
                content: `검수 자료는 한 번에 ${MAX_REVIEWS_PER_ROUND}건까지 읽습니다. 이 공고는 실행하지 않았습니다 — 앞의 공고를 판정한 뒤 다음 차례에 다시 부르세요.`,
              });
              continue;
            }
            const activity = describeToolCall(call.function.name, args);
            if (call.function.name === 'view_source_images') {
              setLines((current) => [...current, { kind: 'activity', text: activity }]);
              const { result, images: seen, followUp } = await viewSourceImages(args);
              messages.push({ role: 'tool', tool_call_id: call.id, content: result });
              if (followUp) {
                followUps.push(followUp);
                setLines((current) => [
                  ...current,
                  {
                    kind: 'activity',
                    text: `원문 이미지 ${seen.length}장을 봤습니다.`,
                    images: seen,
                  },
                ]);
              }
              continue;
            }
            setLines((current) => [...current, { kind: 'activity', text: activity }]);
            const result = await runTool(call.function.name, args, context);
            messages.push({ role: 'tool', tool_call_id: call.id, content: result });
          }
          messages.push(...followUps);
        }
        messagesRef.current = messages;
      } catch (caught) {
        if (!controller.signal.aborted) {
          setError(caught instanceof Error ? caught.message : 'AI 비서가 답하지 못했습니다.');
        }
        // 끊긴 왕복은 대화에 남기지 않는다. 도구 호출에 짝이 되는 결과가 빠지면 다음 호출이 거절된다.
      } finally {
        setIsBusy(false);
        abortRef.current = null;
      }
    },
    [isBusy, navigate, queryClient],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    messagesRef.current = [];
    setLines([]);
    setError('');
  }, []);

  return { lines, error, isBusy, send, stop, reset };
}
