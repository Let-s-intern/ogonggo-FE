import { httpClient } from '@ogonggo/api';
import type {
  SuccessResponsePageResponseUserBootcampSummaryResponse,
  SuccessResponsePageResponseUserJobSummaryResponse,
} from '@ogonggo/api';
import { findHostsWithoutLogo, saveHostLogo } from '@/entities/activity/api/activityRepository';
import { hostNames, pickLogo } from '../lib/hostLogo';

const CONCURRENCY = 4;

type ListResponse =
  | SuccessResponsePageResponseUserJobSummaryResponse
  | SuccessResponsePageResponseUserBootcampSummaryResponse;

async function findLogo(host: string): Promise<string | undefined> {
  for (const name of hostNames(host)) {
    for (const kind of ['jobs', 'bootcamps']) {
      const params = new URLSearchParams({ size: '20', keyword: name });
      const response = await httpClient<ListResponse>(`/api/v1/${kind}?${params}`);
      const logo = pickLogo(name, response.data?.items ?? []);
      if (logo) {
        return logo;
      }
    }
  }
  return undefined;
}

/**
 * 로고가 없는 주최사를 오공고의 공고·부트캠프에서 이름으로 찾아 채운다. 못 찾은 곳은 다음 수집 때 다시 찾는다.
 * 백엔드가 응답하지 않아도 수집은 성공으로 두고, 채운 주최사 수만 돌려준다.
 */
export async function fillHostLogos(deadline: number): Promise<number> {
  const queue = await findHostsWithoutLogo();
  let filled = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (Date.now() < deadline) {
        const host = queue.shift();
        if (!host) {
          return;
        }
        try {
          const logo = await findLogo(host);
          if (logo) {
            await saveHostLogo(host, logo);
            filled += 1;
          }
        } catch (error) {
          console.error('주최사 로고를 찾지 못함', host, error);
        }
      }
    }),
  );
  return filled;
}
