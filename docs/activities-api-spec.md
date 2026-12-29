# 대외활동·공모전 API 명세

> 작성일: 2026-12-29
> 대상: `ogonggo-BE` 의 `ogonggo-core`, `ogonggo-api-user`, `ogonggo-api-admin`
> 상태: 제안. 백엔드에 아직 없는 도메인이다. 이름과 규칙은 부트캠프(`bootcamp`)를 따랐다.

## 1. 만들 API

| 단계 | API    | 메서드와 경로                                            | 설명                            | 인증        |
| ---- | ------ | -------------------------------------------------------- | ------------------------------- | ----------- |
| 1    | 사용자 | `GET /api/v1/activities`                                 | 목록, 필터, 검색                | 없음        |
| 1    | 사용자 | `GET /api/v1/activities/{activityId}`                    | 상세                            | 없음        |
| 1    | 사용자 | `GET /api/v1/enums`                                      | 이미 있음. 5장의 enum 을 더한다 | 없음        |
| 1    | 관리자 | `POST /api/v1/internal/activities`                       | 수집한 글 등록                  | 내부 API 키 |
| 1    | 관리자 | `GET /api/v1/internal/activities?sourceUrl=`             | 원문 주소로 식별자 찾기         | 내부 API 키 |
| 1    | 관리자 | `PUT /api/v1/internal/activities/{activityId}`           | 수집한 글 교체                  | 내부 API 키 |
| 1    | 관리자 | `DELETE /api/v1/internal/activities/{activityId}`        | 소프트 삭제                     | 내부 API 키 |
| 2    | 사용자 | `GET /api/v1/activity-bookmarks`                         | 내 북마크 목록                  | 로그인      |
| 2    | 사용자 | `POST`, `DELETE /api/v1/activity-bookmarks/{activityId}` | 북마크 등록과 해제              | 로그인      |
| 2    | 사용자 | `POST /api/v1/events`                                    | 이미 있음. 대상 종류를 더한다   | 없음        |

1단계는 화면을 여는 데 필요한 것이고, 2단계는 그 뒤에 붙여도 된다. 대외활동과 공모전은 한 리소스이고 `type` 으로 나눈다.

응답 형식, 페이지, 검증 오류는 `docs/architecture` 의 기존 규칙과 같아 여기 적지 않는다.

## 2. 목록 `GET /api/v1/activities`

접수가 끝난 글, 숨긴 글, 지운 글, 중복으로 표시한 글은 어떤 조건에서도 주지 않는다.

### 요청

| 이름                | 타입                        | 기본값       | 설명                                                                |
| ------------------- | --------------------------- | ------------ | ------------------------------------------------------------------- |
| `page`              | Int                         | 1            | 1 이상                                                              |
| `size`              | Int                         | 10           | 1~100. 화면은 12와 4를 보낸다                                       |
| `sort`              | `ActivitySortType`          | `LATEST`     | 화면의 기본 정렬은 `DEADLINE` 이고 항상 보낸다                      |
| `type`              | `ActivityType`              | 전체         | 대외활동 또는 공모전                                                |
| `recruitmentStatus` | `ActivityRecruitmentStatus` | `RECRUITING` | 저장하지 않고 요청 시각으로 가른다                                  |
| `keyword`           | String                      | 없음         | 2~100자. `title`, `companyName` 부분 일치. 대소문자를 가리지 않는다 |
| `field`             | `ActivityField`             | 없음         | 분야                                                                |
| `target`            | `ActivityTarget`            | 없음         | 대상. `NO_LIMIT` 인 글은 어떤 값을 보내도 걸린다                    |
| `region`            | `Region`                    | 없음         | 활동 지역. 이미 있는 enum                                           |
| `benefit`           | `ActivityBenefit`           | 없음         | 혜택                                                                |
| `period`            | `ActivityPeriodRange`       | 없음         | 활동 기간 구간                                                      |
| `prize`             | `ActivityPrizeRange`        | 없음         | 총상금 구간                                                         |
| `organizationType`  | `ActivityOrganizationType`  | 없음         | 주최 기관 유형                                                      |

필터는 하나씩만 고르고, 여러 필터는 모두 만족해야 한다. 값이 `null` 인 글은 그 필터를 쓰면 빠진다.

### 상태와 정렬의 조건

| 값             | 조건                                                                   |
| -------------- | ---------------------------------------------------------------------- |
| `RECRUITING`   | 시작 일시가 없거나 지났고, 종료 일시가 없거나 남았다                   |
| `CLOSING_SOON` | `RECRUITING` 가운데 종료일이 오늘부터 3일 뒤까지다. 상시 모집은 빠진다 |
| `UPCOMING`     | 시작 일시가 아직 오지 않았다                                           |
| `LATEST`       | `id DESC`                                                              |
| `DEADLINE`     | `recruitmentEndAt ASC, id DESC`. 종료 일시가 없는 글은 맨 뒤           |

### 응답 `data.items[]`

값이 없으면 `null`, 배열은 빈 배열이다.

| 필드                     | 타입                | null   | 설명                           |
| ------------------------ | ------------------- | ------ | ------------------------------ |
| `id`                     | Long                | 아니오 | 백엔드가 새로 매기는 식별자    |
| `type`                   | `ActivityType`      | 아니오 |                                |
| `title`                  | String              | 아니오 |                                |
| `companyName`            | String              | 아니오 | 주최사 이름                    |
| `fields`                 | `ActivityField[]`   | 아니오 | 원문 순서. 첫 값이 대표 분야다 |
| `targets`                | `ActivityTarget[]`  | 아니오 |                                |
| `regions`                | `Region[]`          | 아니오 | 공모전은 빈 배열               |
| `benefits`               | `ActivityBenefit[]` | 아니오 |                                |
| `recruitmentStartAt`     | LocalDateTime       | 예     |                                |
| `recruitmentEndAt`       | LocalDateTime       | 예     | `null` 이면 상시 모집          |
| `activityStartDate`      | LocalDate           | 예     | 공모전은 `null`                |
| `activityEndDate`        | LocalDate           | 예     | 공모전은 `null`                |
| `prizeAmount`            | Long                | 예     | 총상금(원). 대외활동은 `null`  |
| `representativeImageUrl` | String              | 예     | 썸네일이나 포스터              |
| `logoUrl`                | String              | 예     | 주최사 로고                    |

본문(`content`)은 한 건이 최대 약 21KB 라 목록에 넣지 않는다.

```json
{
  "status": 200,
  "message": "요청이 성공했습니다.",
  "data": {
    "items": [
      {
        "id": 101,
        "type": "ACTIVITY",
        "title": "브랜드 콘텐츠 서포터즈 3기 모집",
        "companyName": "온도컴퍼니",
        "fields": ["SUPPORTERS", "MARKETER"],
        "targets": ["UNIVERSITY_STUDENT"],
        "regions": ["SEOUL"],
        "benefits": ["ACTIVITY_ALLOWANCE", "CERTIFICATE"],
        "recruitmentStartAt": "2026-12-21T00:00:00",
        "recruitmentEndAt": "2027-01-10T23:59:59",
        "activityStartDate": "2027-02-01",
        "activityEndDate": "2027-04-30",
        "prizeAmount": null,
        "representativeImageUrl": "https://example.com/poster.png",
        "logoUrl": null
      }
    ],
    "pageInfo": { "pageNum": 1, "pageSize": 12, "totalElements": 87, "totalPages": 8 }
  }
}
```

## 3. 상세 `GET /api/v1/activities/{activityId}`

접수가 끝난 글과 중복으로 표시한 글도 200 으로 준다. 이미 공유한 주소가 깨지지 않아야 한다. 없거나, 지웠거나, 숨긴 글은
404 `ACTIVITY_NOT_FOUND` 다.

목록의 모든 필드에 아래를 더한다.

| 필드                | 타입                        | null   | 설명                                      |
| ------------------- | --------------------------- | ------ | ----------------------------------------- |
| `capacity`          | Int                         | 예     | 모집 인원                                 |
| `organizationType`  | `ActivityOrganizationType`  | 예     | 주최 기관 유형                            |
| `applicationMethod` | `ActivityApplicationMethod` | 예     |                                           |
| `applicationUrl`    | String                      | 예     | 접수 페이지                               |
| `homepageUrl`       | String                      | 예     | 주최사 홈페이지                           |
| `content`           | String                      | 예     | 본문 HTML. 나누지 않은 원문을 그대로 준다 |
| `sourceUrl`         | String                      | 아니오 | 원문 주소. 출처 표시에 쓴다               |

## 4. 수집용 내부 API

계약은 AI 서버 부트캠프(`/api/v1/internal/bootcamps`)와 같다. 인증은 `X-Internal-Api-Key` 헤더다.

| 요청              | 성공                                            | 실패                                                          |
| ----------------- | ----------------------------------------------- | ------------------------------------------------------------- |
| `POST`            | 201, `data.activityId`. 검수 없이 바로 게시한다 | 같은 `sourceUrl` 의 글이 있으면 409 `ACTIVITY_ALREADY_EXISTS` |
| `GET ?sourceUrl=` | 200, `data.activityId`                          | 404 `ACTIVITY_NOT_FOUND`                                      |
| `PUT`             | 200, `data: null`. 게시 상태는 바꾸지 않는다    | 404 `ACTIVITY_NOT_FOUND`                                      |
| `DELETE`          | 200, `data: null`. 반복해도 200                 | 404 `ACTIVITY_NOT_FOUND`                                      |

`POST` 와 `PUT` 은 같은 본문을 받는다. 3장의 응답 필드에서 `id` 만 뺀 것이고, 검증은 다음과 같다.

| 필드                                               | 필수   | 검증                                                                                |
| -------------------------------------------------- | ------ | ----------------------------------------------------------------------------------- |
| `type`, `title`, `companyName`, `sourceUrl`        | 예     | `title` 255자, `companyName` 150자, `sourceUrl` 2048자 이하의 URL                   |
| `fields`                                           | 예     | 1개 이상. `type` 에 속한 값만                                                       |
| `targets`, `regions`, `benefits`                   | 아니오 | 빠지면 빈 배열. `benefits` 는 `type` 에 속한 값만                                   |
| `recruitmentStartAt`, `recruitmentEndAt`           | 아니오 | 시작이 종료보다 늦을 수 없다. 원문에 시각이 없으면 `00:00:00`, `23:59:59` 로 보낸다 |
| `activityStartDate`, `activityEndDate`             | 아니오 | 시작이 종료보다 늦을 수 없다. `CONTEST` 면 받지 않는다                              |
| `capacity`, `prizeAmount`                          | 아니오 | 1 이상. 원문의 `0` 은 미정이라 보내지 않는다. `prizeAmount` 는 `CONTEST` 만         |
| `applicationMethod`, `applicationUrl`              | 아니오 | `EXTERNAL_PAGE` 면 `applicationUrl` 필수, `EMAIL` 이면 받지 않는다                  |
| `representativeImageUrl`, `logoUrl`, `homepageUrl` | 아니오 | 2048자 이하의 URL                                                                   |
| `content`                                          | 아니오 | 서버가 허용 태그만 남긴다(`JobSourceHtmlSanitizer` 와 같은 기준)                    |

담당자 이름·이메일·전화 필드는 받지 않는다. 본문 안에 적힌 연락처는 본문에 남는다.

### 중복 글

주최사와 주관사가 같은 모집을 따로 올려 `sourceUrl` 만으로는 걸러지지 않는다. 수집한 194건 가운데 13건이 그랬다. 저장한 뒤
`type` 이 같고 접수 시작이나 종료가 같은 글끼리 견줘, 아래 하나라도 맞으면 중복이다.

| 기준                           | 함께 맞아야 하는 것                        |
| ------------------------------ | ------------------------------------------ |
| 글자와 숫자만 남긴 제목이 같다 | 없음                                       |
| 본문이 85% 이상 겹친다         | 접수 종료가 같다. 본문이 200자 이상이다    |
| 제목이 60% 이상 겹친다         | 접수 시작과 종료, `applicationUrl` 이 같다 |

가장 최근 글을 남기고 나머지는 `duplicate_of_id` 에 남긴 글의 식별자를 적는다. 지우지 않는다. 참고 구현은 `ogonggo-FE` 의
`apps/web/src/entities/activity/model/duplicates.ts` 다.

## 5. enum

core 에 두고 `EnumOptionReader` 와 `glossary.md` 에 등록한다. 화면은 필터 선택지와 라벨을 `GET /api/v1/enums` 에서 읽는다.
`ActivityField` 와 `ActivityBenefit` 은 종류마다 값이 달라 `HierarchicalEnumField` 로 만들고 `parent` 에 `ActivityType` 을 준다.

| enum                        | 값(라벨)                                                                                                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ActivityType`              | `ACTIVITY`(대외활동), `CONTEST`(공모전)                                                                                                                                                         |
| `ActivityRecruitmentStatus` | `RECRUITING`(접수중), `CLOSING_SOON`(마감임박), `UPCOMING`(접수예정)                                                                                                                            |
| `ActivitySortType`          | `LATEST`(최신순), `DEADLINE`(마감일순)                                                                                                                                                          |
| `ActivityTarget`            | `NO_LIMIT`(대상 제한 없음), `UNIVERSITY_STUDENT`(대학생), `GENERAL`(직장인/일반인), `TEENAGER`(청소년)                                                                                          |
| `ActivityApplicationMethod` | `EXTERNAL_PAGE`(접수페이지), `EMAIL`(이메일)                                                                                                                                                    |
| `ActivityOrganizationType`  | `LARGE`(대기업), `MID_SIZED`(중견기업), `SMALL`(중소기업), `STARTUP`(스타트업), `PUBLIC`(공공기관/공기업), `NON_PROFIT`(비영리단체/협회/재단), `STUDENT_CLUB`(동아리/학생자치단체), `ETC`(기타) |

구간 enum 은 저장하지 않고 조회 조건으로만 쓴다. 활동 일수는 시작일과 종료일을 모두 센다.

| enum                  | 값(라벨)                          | 조건                               |
| --------------------- | --------------------------------- | ---------------------------------- |
| `ActivityPeriodRange` | `UP_TO_1_MONTH`(1개월 이하)       | 45일 이하                          |
|                       | `MONTHS_2_TO_3`(2~3개월)          | 46~106일                           |
|                       | `MONTHS_4_TO_6`(4~6개월)          | 107~197일                          |
|                       | `FROM_7_MONTHS`(7개월 이상)       | 198일 이상                         |
| `ActivityPrizeRange`  | `UNDER_1M`(100만원 미만)          | 1,000,000원 미만                   |
|                       | `FROM_1M_TO_5M`(100만~500만원)    | 1,000,000원 이상 5,000,000원 미만  |
|                       | `FROM_5M_TO_10M`(500만~1,000만원) | 5,000,000원 이상 10,000,000원 미만 |
|                       | `FROM_10M`(1,000만원 이상)        | 10,000,000원 이상                  |

| enum              | `parent`   | 값(라벨)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ActivityField`   | `ACTIVITY` | `SUPPORTERS`(서포터즈), `PRESS`(기자단), `MARKETER`(마케터), `MENTORING`(멘토링), `LECTURE`(강연), `PANEL`(체험단), `VOLUNTEER_DOMESTIC`(봉사단-국내), `VOLUNTEER_OVERSEAS`(봉사단-해외), `OVERSEAS_TOUR_PAID`(해외탐방-유료), `EDUCATION`(교육), `ACTIVITY_ETC`(기타)                                                                                                                                                                         |
| `ActivityField`   | `CONTEST`  | `PLANNING_IDEA`(기획/아이디어), `ADVERTISING_MARKETING`(광고/마케팅), `PHOTO_VIDEO`(사진/영상/UCC), `DESIGN_ART`(디자인/순수미술/공예), `CHARACTER_GAME`(캐릭터/만화/게임), `LITERATURE`(문학/시나리오), `NAMING_SLOGAN`(네이밍/슬로건), `ARTS_FASHION`(예체능/패션), `EXHIBITION`(전시/페스티벌), `ARCHITECTURE`(건축/건설/인테리어), `SCIENCE`(과학/공학), `ACADEMIC`(학술), `BUSINESS_STARTUP`(창업), `OVERSEAS`(해외), `CONTEST_ETC`(기타) |
| `ActivityBenefit` | `ACTIVITY` | `ACTIVITY_ALLOWANCE`(활동비), `CERTIFICATE`(수료증 및 인증서), `GIFT`(사은품 지급), `VOLUNTEER_HOURS`(봉사활동시간), `EXPERT_MENTORING`(전문가/임직원 멘토링), `PRACTICAL_TRAINING`(실무 교육), `EVENT_PARTICIPATION`(행사 참여), `INTERNSHIP`(인턴쉽 기회), `TRANSPORTATION`(교통비), `HIRING_ADVANTAGE`(입사시 혜택)                                                                                                                         |
| `ActivityBenefit` | `CONTEST`  | `AWARD`(상장 수여), `OVERSEAS_TRAINING`(해외연수), `EXHIBITION_CHANCE`(전시기회), `COMMERCIALIZATION`(실제상용화), `EMPLOYMENT`(인턴/정규직채용), `CONTEST_BENEFIT_ETC`(기타)                                                                                                                                                                                                                                                                  |

라벨은 수집한 181건에 나온 이름이다. 원문에 다른 이름이 더 있을 수 있다. 수집하는 쪽이 모르는 분야를 만나면 기타로 보내고, 모르는
혜택·대상·지역은 빼고 보낸 뒤 로그로 남긴다.

지역은 원문의 `지역 제한없음` 을 `NATIONWIDE` 로, `전라` 를 `JEONBUK` 과 `JEONNAM_GWANGJU` 두 값으로 보낸다.

## 6. 저장

| 테이블                                                                         | 열과 제약                                                                                                                                |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `activities`                                                                   | 3장의 단일 값 필드, `publication_status`, `source`, `duplicate_of_id`, `created_at`, `updated_at`, `deleted_at`. `content` 는 `LONGTEXT` |
| `activity_fields`, `activity_targets`, `activity_regions`, `activity_benefits` | `activity_id`, 값, `display_order`. `(activity_id, 값)` 유니크                                                                           |
| `activity_metrics`, `activity_bookmarks`                                       | 2단계. 부트캠프의 같은 테이블과 같은 구조                                                                                                |

- 인덱스는 목록의 고정 조건과 정렬인 `(type, publication_status, deleted_at, recruitment_end_at)` 을 제안한다.
- 접수 상태를 저장하지 않으므로 자동 마감 작업은 필요 없다.
- `source` 는 지금 `ContentSource.CRAWLER` 하나다.
- 운영은 `ddl-auto=none` 이라 배포 전에 `CREATE` SQL 을 먼저 실행해야 한다.

수집한 181건(대외활동 91, 공모전 90)에서 값이 비는 필드는 아래뿐이다. 나머지는 모두 값이 있다.

| 필드                | 대외활동에 있는 수 | 공모전에 있는 수 |
| ------------------- | ------------------ | ---------------- |
| `activityStartDate` | 91                 | 0                |
| `activityEndDate`   | 89                 | 0                |
| `capacity`          | 41                 | 0                |
| `regions`           | 74                 | 0                |
| `prizeAmount`       | 0                  | 48               |
| `organizationType`  | 29                 | 90               |
| `applicationMethod` | 85                 | 90               |
| `applicationUrl`    | 77                 | 76               |
| `homepageUrl`       | 57                 | 50               |
| `logoUrl`           | 4                  | 2                |

## 7. 2단계

| 기능             | 바꿀 것                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 북마크           | 부트캠프 북마크와 같은 계약. 중복 등록은 409 `ACTIVITY_BOOKMARK_ALREADY_EXISTS`. 목록과 상세 응답에 `bookmarked`(Boolean), `bookmarkCount`(Long)를 더한다 |
| 조회수           | `ContentEventTargetType` 에 `ACTIVITY` 를 더하고 `VIEW` 이벤트로 올린다. 목록과 상세 응답에 `viewCount`(Long)를 더한다                                    |
| 배너 광고        | `AdvertisementProductPosition` 에 `ACTIVITY_LIST_TOP_BANNER` 를 더한다                                                                                    |
| 목록 안 광고     | `AdvertisementProductPosition` 에 `ACTIVITY_LIST`, `AdvertisementExposureTargetType` 에 `ACTIVITY` 를 더한다                                              |
| 공모전 팀원 모집 | 모집글에 선택 값 `activityId` 를 더하고, `GET /api/v1/recruitment-posts` 에 `activityId` 조건을 더한다                                                    |

## 8. 정해야 할 것

| 질문                                                 | 이 문서의 제안                                                                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 링커리어 자료를 운영에 쓸지                          | 정하지 않았다. 약관과 데이터베이스권 검토가 끝나야 한다. 수집 API 를 열기 전에 정한다                                               |
| 수집을 누가 하는지                                   | 정하지 않았다. 지금은 웹 서버가 3시간마다 수집해 자체 DB 에 넣는다. 4장 API 는 누가 불러도 같다                                     |
| `지역 제한없음` 인 글을 다른 지역 필터에도 보일지    | 보이지 않는다. 지역이 있는 74건 중 60건이 여기 해당해, 보이지 않으면 지역별 결과가 적다                                             |
| 상금 이상값을 어떻게 할지                            | 정하지 않았다. 원문이 만원 단위로 650000(65억원)인 공모전이 1건 있어 원문의 단위 실수로 의심된다. 수집하는 쪽에서 상한을 둘 수 있다 |
| 운영자가 고치거나 숨기는 관리자 콘솔 API 가 필요한지 | 넣지 않았다. 필요하면 `/api/v1/admin/activities` 로 부트캠프와 같게 만든다                                                          |
