import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listUrl, parseDetail, parseDetailOutcome, parseList } from './linkareer';

function page(cache: Record<string, unknown>): string {
  const data = { props: { pageProps: { __APOLLO_STATE__: cache } } };
  // Next.js 와 같이 `<` 를 이스케이프해 본문 안의 `</script>` 가 태그를 끊지 않게 한다.
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return `<html><script id="__NEXT_DATA__" type="application/json">${json}</script></html>`;
}

const ACTIVITY = {
  title: ' 가상 서포터즈  1기 ',
  organizationName: '가상회사',
  activityTypeID: 1,
  categories: [{ __ref: 'Category:1' }, { __ref: 'Category:2' }],
  interests: [{ __ref: 'Interest:8' }],
  targets: [{ __ref: 'ActivityTarget:1' }],
  regions: [{ id: '1', name: '서울' }],
  // 2027-01-10 23:59:59 KST
  recruitCloseAt: 1799593199999,
  recruitScale: '30',
  applyDetail: 'https://apply.example.com/form',
  thumbnailImage: { __ref: 'ActivityFile:10' },
  detailText: { __ref: 'ActivityText:20' },
  managerEmail: 'person@example.com',
};
const NAMES = {
  'Category:1': { name: '마케터' },
  'Category:2': { name: '서포터즈' },
  'Interest:8': { name: '경영/컨설팅/마케팅' },
  'Interest:13': { name: '과학/공학/기술/IT' },
  'ActivityTarget:1': { name: '대학생' },
  'ActivityFileType:2': { id: '2', name: '포스터' },
  'ActivityFileType:4': { id: '4', name: '썸네일' },
  'ActivityFile:10': {
    url: 'https://api.linkareer.com/attachments/10',
    type: { __ref: 'ActivityFileType:4' },
  },
  'ActivityFile:11': {
    url: 'https://api.linkareer.com/attachments/11',
    type: { __ref: 'ActivityFileType:2' },
  },
  'ActivityText:20': {
    text: '<p style="color:red">모집합니다</p><script>alert(1)</script><img src="https://media-cdn.linkareer.com/se2editor/image/1" onerror="alert(2)"><a href="https://example.com">안내</a><a href="javascript:alert(3)">위험</a>',
  },
};
const detail = (overrides: object = {}) =>
  parseDetail(page({ ...NAMES, 'Activity:7': { ...ACTIVITY, ...overrides } }), 7);

test('목록 주소는 대상 관심분야 필터를 붙이고 본문 질의의 글 번호만 읽는다', () => {
  const url = listUrl(2);
  assert.ok(url.includes('filterBy_interestIDs=8'));
  assert.ok(url.includes('filterBy_interestIDs=13'));
  assert.ok(url.includes('page=2'));

  const html = page({
    ROOT_QUERY: {
      'activityListFromAds({})': [{ __ref: 'Activity:1' }],
      'activities({"page":1})': { nodes: [{ __ref: 'Activity:7' }, { __ref: 'Activity:8' }] },
    },
  });
  assert.deepEqual(parseList(html), [7, 8]);
  assert.deepEqual(parseList('<html></html>'), []);
});

test('상세의 모집 정보·썸네일·본문을 읽고 담당자 정보는 담지 않는다', () => {
  const activity = detail();
  assert.equal(activity?.title, '가상 서포터즈 1기');
  assert.equal(activity?.categoryCode, 'supporters');
  assert.equal(activity?.category, '마케터 · 서포터즈');
  assert.equal(activity?.target, '대학생');
  assert.equal(activity?.region, '서울');
  assert.equal(activity?.recruitEnd, '2027-01-10');
  assert.equal(activity?.capacity, '30명');
  assert.equal(activity?.applyUrl, 'https://apply.example.com/form');
  assert.equal(activity?.thumbnailUrl, 'https://api.linkareer.com/attachments/10');
  assert.ok(activity?.detailHtml?.includes('<p>모집합니다</p>'));
  assert.ok(
    activity?.detailHtml?.includes('<img src="https://media-cdn.linkareer.com/se2editor/image/1"'),
  );
  assert.ok(activity?.detailHtml?.includes('rel="noopener noreferrer"'));
  assert.ok(!activity?.detailHtml?.includes('<script'));
  assert.ok(!activity?.detailHtml?.includes('onerror'));
  assert.ok(!activity?.detailHtml?.includes('javascript:'));
  assert.ok(!activity?.detailHtml?.includes('style='));
  assert.ok(!JSON.stringify(activity).includes('person@example.com'));
});

test('썸네일이 없으면 첨부파일의 포스터를 쓰고, 빈 본문은 비운다', () => {
  const fallback = detail({
    thumbnailImage: null,
    files: [{ __ref: 'ActivityFile:11' }],
    detailText: '<p><br></p>',
  });
  assert.equal(fallback?.thumbnailUrl, 'https://api.linkareer.com/attachments/11');
  assert.equal(fallback?.detailHtml, undefined);
});

test('5개 대상 직군 공고만 통과시키고 활동 유형 탭 분류는 기존 규칙을 따른다', () => {
  assert.equal(
    detail({ title: '채용 브랜딩 HR 서포터즈', categories: [{ __ref: 'Category:2' }] })
      ?.categoryCode,
    'supporters',
  );
  assert.equal(
    detail({ title: 'B2B 세일즈 마케터', categories: [{ __ref: 'Category:1' }] })?.categoryCode,
    'marketer',
  );
  assert.equal(
    detail({ title: 'AI 에이전트 부트캠프', activityTypeID: 6 })?.categoryCode,
    'education',
  );
  const filtered = parseDetailOutcome(
    page({
      'Activity:9': {
        title: '전국 대학생 헌혈 봉사단 모집',
        organizationName: '가상재단',
        activityTypeID: 1,
        categories: [],
        interests: [],
        detailText: '<p>헌혈 봉사 활동입니다.</p>',
      },
    }),
    9,
  );
  assert.equal(filtered.status, 'filtered');
});

test('정하지 않은 인원과 http 가 아닌 접수처는 버린다', () => {
  assert.equal(detail({ recruitScale: '00' })?.capacity, undefined);
  assert.equal(detail({ applyDetail: 'person@example.com' })?.applyUrl, undefined);
  assert.equal(detail({ applyDetail: 'javascript:alert(1)' })?.applyUrl, undefined);
  assert.equal(detail({ organizationName: '' }), null);
});

test('공모전은 직군으로 거르지 않고 총상금과 주최 기관 유형을 읽는다', () => {
  assert.equal(listUrl(3, 'contest'), 'https://linkareer.com/list/contest?page=3');
  const contest = detail({
    title: '가상 단편소설 공모전',
    activityTypeID: 3,
    categories: [],
    interests: [],
    detailText: '<p>소설을 보내 주세요.</p>',
    tenThousandUnitOfReward: 300,
    organizationType: '공공기관/공기업',
  });
  assert.equal(contest?.kind, 'contest');
  assert.equal(contest?.categoryCode, 'contest');
  assert.equal(contest?.category, '공모전');
  assert.equal(contest?.reward, 300);
  assert.equal(contest?.organizationType, '공공기관/공기업');
  assert.equal(detail({ activityTypeID: 3, tenThousandUnitOfReward: 0 })?.reward, undefined);
  assert.equal(detail()?.kind, 'activity');
});
