# 대외활동·공모전 API 명세

> 작성일: 2026-12-29
> 대상: `ogonggo-BE` 의 `ogonggo-core`, `ogonggo-api-user`, `ogonggo-api-admin`
> 상태: 제안. 백엔드에 아직 없는 도메인이다. 이름과 규칙은 부트캠프(`bootcamp`)를 따랐다.

## 1. 만들 API

| 단계 | API    | 메서드와 경로                                                               | 설명                               | 인증        |
| ---- | ------ | --------------------------------------------------------------------------- | ---------------------------------- | ----------- |
| 1    | 사용자 | `GET /api/v1/activities`                                                    | 목록, 필터, 검색                   | 없음        |
| 1    | 사용자 | `GET /api/v1/activities/{activityId}`                                       | 상세                               | 없음        |
| 1    | 사용자 | `GET /api/v1/enums`                                                         | 이미 있음. 8장의 enum 을 더한다    | 없음        |
| 1    | 관리자 | `POST /api/v1/internal/activities`                                          | 수집한 글 등록                     | 내부 API 키 |
| 1    | 관리자 | `GET /api/v1/internal/activities?sourceUrl=`                                | 원문 주소로 식별자 찾기            | 내부 API 키 |
| 1    | 관리자 | `PUT /api/v1/internal/activities/{activityId}`                              | 수집한 글 교체                     | 내부 API 키 |
| 1    | 관리자 | `DELETE /api/v1/internal/activities/{activityId}`                           | 수집한 글 삭제                     | 내부 API 키 |
| 1    | 관리자 | `GET /api/v1/admin/activities`, `GET /api/v1/admin/activities/{activityId}` | 관리 목록과 상세                   | 관리자      |
| 1    | 관리자 | `PATCH /api/v1/admin/activities/visibility`                                 | 노출과 숨김                        | 관리자      |
| 1    | 관리자 | `DELETE /api/v1/admin/activities/{activityId}`                              | 모든 글 삭제                       | 관리자      |
| 2    | 사용자 | `POST`, `GET /api/v1/users/me/activities`                                   | 기업의 글 등록, 내 글 목록         | 기업회원    |
| 2    | 사용자 | `GET`, `PUT`, `DELETE /api/v1/users/me/activities/{activityId}`             | 내 글 상세, 수정, 삭제             | 기업회원    |
| 2    | 사용자 | `POST /api/v1/users/me/activities/{activityId}/close`, `/start-recruitment` | 접수 마감, 다시 접수               | 기업회원    |
| 2    | 관리자 | `/api/v1/admin/content-reviews`, `/api/v1/admin/content-rejections`         | 이미 있음. 검수 대상에 더한다      | 관리자      |
| 3    | 사용자 | `GET /api/v1/advertisement-exposures`, `/postings`                          | 이미 있음. 광고 자리를 더한다      | 없음        |
| 3    | 사용자 | `POST /api/v1/advertisement-contracts`                                      | 이미 있음. 홍보 대상을 더한다      | 없음        |
| 3    | 사용자 | `POST /api/v1/events`                                                       | 이미 있음. 대상 종류를 더한다      | 없음        |
| 3    | 사용자 | `GET /api/v1/users/me/posting-performance`                                  | 이미 있음. `activityIds` 를 더한다 | 기업회원    |
| 4    | 사용자 | `GET /api/v1/activity-bookmarks`                                            | 내 북마크 목록                     | 로그인      |
| 4    | 사용자 | `POST`, `DELETE /api/v1/activity-bookmarks/{activityId}`                    | 북마크 등록과 해제                 | 로그인      |

1단계는 화면을 여는 데 필요한 것, 2단계는 기업 등록, 3단계는 광고, 4단계는 북마크다. 대외활동과 공모전은 한 리소스이고 `type` 으로 나눈다.
그래서 기업 등록, 삭제, 광고도 API 하나로 두 종류를 함께 다룬다.

응답 형식, 페이지, 검증 오류는 `docs/architecture` 의 기존 규칙과 같아 여기 적지 않는다.

## 2. 목록 `GET /api/v1/activities`

접수가 끝난 글, 숨긴 글, 지운 글, 검수를 통과하지 않은 글, 중복으로 표시한 글은 어떤 조건에서도 주지 않는다. 기업이 마감한 글
(`closedAt` 이 있는 글)은 종료 일시가 남았어도 접수가 끝난 글이다.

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
404 `ACTIVITY_NOT_FOUND` 다. 검수를 통과하지 않은 기업 글도 게시 전이라 404 다.

목록의 모든 필드에 아래를 더한다.

| 필드                | 타입                        | null   | 설명                                                 |
| ------------------- | --------------------------- | ------ | ---------------------------------------------------- |
| `capacity`          | Int                         | 예     | 모집 인원                                            |
| `organizationType`  | `ActivityOrganizationType`  | 예     | 주최 기관 유형                                       |
| `applicationMethod` | `ActivityApplicationMethod` | 예     |                                                      |
| `applicationUrl`    | String                      | 예     | 접수 페이지                                          |
| `homepageUrl`       | String                      | 예     | 주최사 홈페이지                                      |
| `content`           | String                      | 예     | 본문 HTML. 나누지 않은 원문을 그대로 준다            |
| `managerEmail`      | String                      | 예     | 이메일 접수 주소. 기업이 올린 글에만 있다            |
| `closedAt`          | LocalDateTime               | 예     | 기업이 접수를 마감한 일시                            |
| `source`            | `ContentSource`             | 아니오 | `CRAWLER` 또는 `COMPANY`                             |
| `sourceUrl`         | String                      | 예     | 원문 주소. 출처 표시에 쓴다. 기업이 올린 글은 `null` |

## 4. 수집용 내부 API

계약은 AI 서버 부트캠프(`/api/v1/internal/bootcamps`)와 같다. 인증은 `X-Internal-Api-Key` 헤더다.

| 요청              | 성공                                            | 실패                                                                          |
| ----------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| `POST`            | 201, `data.activityId`. 검수 없이 바로 게시한다 | 같은 `sourceUrl` 의 글이 있으면 409 `ACTIVITY_ALREADY_EXISTS`. 지운 글도 센다 |
| `GET ?sourceUrl=` | 200, `data.activityId`                          | 404 `ACTIVITY_NOT_FOUND`                                                      |
| `PUT`             | 200, `data: null`. 게시 상태는 바꾸지 않는다    | 404 `ACTIVITY_NOT_FOUND`                                                      |
| `DELETE`          | 200, `data: null`. 반복해도 200                 | 404 `ACTIVITY_NOT_FOUND`                                                      |

네 요청 모두 수집한 글(`source = CRAWLER`)만 다룬다. 기업이 올린 글의 식별자를 보내면 404 다.

지운 글까지 세는 것은 부트캠프와 다르다. 부트캠프는 지운 글을 세지 않아, 그대로 따르면 관리자가 지운 글을 다음 수집이 다시 올린다.
수집하는 쪽은 `POST` 가 409 이고 `GET` 이 404 이면 지운 글로 보고 건너뛴다.

`POST` 와 `PUT` 은 같은 본문을 받는다. 3장의 응답 필드에서 `id`, `managerEmail`, `closedAt`, `source` 를 뺀 것이고, 검증은 다음과 같다.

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

기업이 올린 글이 있으면 그 글을, 없으면 가장 최근 글을 남긴다. 기업 글은 승인할 때 견준다. 나머지는
`duplicate_of_id` 에 남긴 글의 식별자를 적는다. 지우지 않는다. 참고 구현은 `ogonggo-FE` 의
`apps/web/src/entities/activity/model/duplicates.ts` 다.

## 5. 기업 등록 `/api/v1/users/me/activities`

비즈니스 앱에서 기업회원이 대외활동과 공모전을 올린다. 계약은 기업 부트캠프(`/api/v1/users/me/bootcamps`)와 같다. 기업회원이 아니면 403
`COMPANY_ROLE_REQUIRED`, 남의 글이면 404 `ACTIVITY_NOT_FOUND` 다.

| 요청                                   | 성공                | 하는 일                                                              |
| -------------------------------------- | ------------------- | -------------------------------------------------------------------- |
| `POST`                                 | 201, `data.id`      | 검수 대기(`PENDING`)로 저장한다. 승인 전에는 보이지 않는다           |
| `GET ?page=&size=`                     | 200, `PageResponse` | 내 글을 최신순으로 준다. 지운 글은 뺀다                              |
| `GET /{activityId}`                    | 200                 | 수정 폼을 채우는 데 쓴다                                             |
| `PUT /{activityId}`                    | 200, `data: null`   | 전체를 바꾸고 다시 검수 대기로 돌린다. 그동안 숨긴다                 |
| `POST /{activityId}/close`             | 200, `data: null`   | `closedAt` 을 지금으로 채운다. 이미 마감했으면 그대로 둔다           |
| `POST /{activityId}/start-recruitment` | 200, `data: null`   | `closedAt` 을 비운다. 종료 일시가 지났으면 여전히 접수가 끝난 글이다 |
| `DELETE /{activityId}`                 | 200, `data: null`   | 6장                                                                  |

### 등록과 수정 본문

| 필드                                               | 필수   | 검증                                                                             |
| -------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| `type`, `title`, `companyName`                     | 예     | `title` 255자, `companyName` 150자 이하. `type` 은 등록한 뒤 바꿀 수 없다        |
| `fields`                                           | 예     | 1개 이상. `type` 에 속한 값만                                                    |
| `content`                                          | 예     | 서버가 허용 태그만 남긴다                                                        |
| `representativeImageUrl`                           | 예     | 2048자 이하의 URL. 기존 이미지 업로드 API 로 올린 주소                           |
| `applicationMethod`                                | 예     | `EXTERNAL_PAGE` 면 `applicationUrl` 필수, `EMAIL` 이면 `managerEmail` 필수       |
| `applicationUrl`, `managerEmail`                   | 조건   | `applicationUrl` 2048자, `managerEmail` 320자 이하. 고른 접수 방법의 값만 받는다 |
| `targets`, `regions`, `benefits`                   | 아니오 | 4장과 같다. `CONTEST` 면 `regions` 를 받지 않는다                                |
| `recruitmentStartAt`, `recruitmentEndAt`           | 아니오 | 시작이 종료보다 늦을 수 없다. 종료를 비우면 상시 모집                            |
| `activityStartDate`, `activityEndDate`, `capacity` | 아니오 | 4장과 같다. `CONTEST` 면 받지 않는다                                             |
| `prizeAmount`                                      | 아니오 | 1 이상(원). `CONTEST` 만                                                         |
| `organizationType`, `logoUrl`, `homepageUrl`       | 아니오 | URL 은 2048자 이하                                                               |

`sourceUrl` 은 받지 않는다. 이메일 주소는 접수 방법이 이메일일 때만 받고 상세에 그대로 보인다.

목록 응답은 2장의 필드에 `publicationStatus`, `reviewStatus`, `closedAt` 을, 상세 응답은 3장의 필드에 `publicationStatus`, `reviewStatus` 를 더한다.

### 등록할 때 함께 일어나는 일

부트캠프 등록과 같다. 한 트랜잭션에서 아래를 한다.

- 올린 이미지를 글에 붙인다(`ImageAssetManager.attachImageUrls`).
- 비즈니스 공고 광고 계약을 만든다(`appendForCompanyPosting`). `promotionTarget` 은 `ACTIVITY` 이고 계약 상태는 검수 상태를 따른다.
- `CompanyPostingRegisteredEvent` 를 낸다. `CompanyPostingType` 에 `ACTIVITY` 를 더해 Slack 알림이 가게 한다.

### 검수

기존 검수 API 를 그대로 쓰고 `ContentReviewTargetType` 에 `ACTIVITY` 를 더한다. 경로의 `{type}` 은 `activity` 다. 승인하면 바로 게시하고,
반려하면 사유를 남기고 숨긴다. 수집한 글은 검수하지 않으므로 `reviewStatus` 가 `null` 이다.

## 6. 삭제

세 곳에서 지운다. 모두 `deletedAt` 을 채우는 소프트 삭제이고, 이미 지운 글을 다시 지워도 200 이다.

| 누가        | 경로                                              | 지울 수 있는 글 |
| ----------- | ------------------------------------------------- | --------------- |
| 기업회원    | `DELETE /api/v1/users/me/activities/{activityId}` | 자기가 올린 글  |
| 관리자      | `DELETE /api/v1/admin/activities/{activityId}`    | 모든 글         |
| 수집하는 쪽 | `DELETE /api/v1/internal/activities/{activityId}` | 수집한 글       |

지운 뒤에는 이렇게 된다.

| 대상             | 결과                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| 목록과 상세      | 목록에서 빠지고 상세는 404 다. 기업의 내 글 목록에서도 빠진다                                                        |
| 다시 수집        | 올라오지 않는다. 4장의 `POST` 가 409 를 준다                                                                         |
| 중복으로 묶인 글 | 기업이나 관리자가 지우면 `duplicate_of_id` 로 그 글을 가리키는 글도 함께 지운다. 그대로 두면 상세 주소로 계속 열린다 |
| 광고             | 노출 설정은 남고 공개 조회에서만 빠진다. 계약과 리포트는 남는다. 부트캠프와 같다                                     |

되살리는 API 는 두지 않는다. 잠깐 내리는 것은 숨김으로 한다.

관리 목록은 `GET /api/v1/admin/bootcamps` 의 `page`, `size`, `sort`, `keyword`, `visibility`, `source`, `reviewStatus` 에 `type` 을 더한다.
숨김은 `PATCH /api/v1/admin/bootcamps/visibility` 와 같은 `ids`, `visibility` 본문을 받는다. 승인하지 않은 기업 글은 노출로 바꿀 수 없다(409
`REVIEW_NOT_APPROVED`).

## 7. 광고

대외활동과 공모전 모두 광고할 수 있다. 새 API 는 없고 기존 광고 API 가 아는 종류를 늘린다.

| enum                                   | 더할 값                                                  | 쓰는 곳                                      |
| -------------------------------------- | -------------------------------------------------------- | -------------------------------------------- |
| `AdvertisementContractPromotionTarget` | `ACTIVITY`(대외활동·공모전)                              | 광고 신청 폼의 홍보 대상, 계약의 리포트 대상 |
| `AdvertisementExposureTargetType`      | `ACTIVITY`(대외활동·공모전)                              | 목록 안 광고가 띄울 글                       |
| `AdvertisementProductPosition`         | `ACTIVITY_LIST_TOP_BANNER`(대외활동 목록 상단), `BANNER` | 상단 배너                                    |
| `AdvertisementProductPosition`         | `ACTIVITY_LIST`(대외활동 목록 상단 고정), `JOB_POSTING`  | 목록 안 광고 카드                            |
| `ContentEventTargetType`               | `ACTIVITY`(대외활동·공모전)                              | 조회, 지원 클릭, 카드 노출 집계              |

| 바꿀 곳                                                                  | 내용                                                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `AdvertisementExposure.targetTypeOf`                                     | `ACTIVITY_LIST` 자리는 `ACTIVITY` 만 받는다                                                                      |
| `AdvertisementExposureTargetValidator`                                   | 지우지 않은 글인지 확인한다                                                                                      |
| `GET /api/v1/advertisement-exposures/postings`                           | 응답에 `activity` 를 더한다. 값은 2장 목록 항목과 같고, 다른 종류면 `null` 이다. 게시 중이고 접수 중인 글만 준다 |
| `AdvertisementContractTargetReader`, `AdvertisementContractReportReader` | `ACTIVITY` 의 제목, 회사명, 이미지를 읽는다. 저장 수는 북마크(4단계)가 생기기 전까지 0 이다                      |
| `ContentEventType.accepts`                                               | `CARD_IMPRESSION` 이 `ACTIVITY` 도 받게 한다. 지금은 채용공고와 부트캠프만 받는다                                |
| `ContentEventValidator`                                                  | 게시 중인 글인지 확인한다                                                                                        |
| `GET /api/v1/users/me/posting-performance`                               | 요청에 `activityIds`, 응답에 `activities` 를 더한다                                                              |

- 광고 카드의 대외활동과 공모전 구분은 `activity.type` 으로 한다. 화면은 공모전 탭에서 공모전 광고만 보여 준다.
- 수집한 글도 광고할 수 있다. 기업회원이 올린 글이 아니어도 관리자가 노출에 걸 수 있는 것은 부트캠프와 같다.
- 조회수는 `VIEW` 이벤트로 올린다. 목록과 상세 응답에 `viewCount`(Long)를 더한다.
- 새 자리는 관리자가 광고 상품을 만들어야 노출을 걸 수 있다.

## 8. enum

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

## 9. 저장

| 테이블                                                                         | 열과 제약                                                                                                                                                        |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `activities`                                                                   | 3장의 단일 값 필드, `owner_user_id`, `publication_status`, `review_status`, `duplicate_of_id`, `created_at`, `updated_at`, `deleted_at`. `content` 는 `LONGTEXT` |
| `activity_fields`, `activity_targets`, `activity_regions`, `activity_benefits` | `activity_id`, 값, `display_order`. `(activity_id, 값)` 유니크                                                                                                   |
| `activity_metrics`(3단계), `activity_bookmarks`(4단계)                         | 부트캠프의 같은 테이블과 같은 구조                                                                                                                               |

- 인덱스는 목록의 고정 조건과 정렬인 `(type, publication_status, deleted_at, recruitment_end_at)`, 검수 대기 조회용 `(review_status, deleted_at)`,
  내 글 목록용 `(owner_user_id, deleted_at)` 을 제안한다.
- 접수 상태를 저장하지 않으므로 자동 마감 작업은 필요 없다.
- `source` 는 `ContentSource` 의 `CRAWLER` 와 `COMPANY` 를 쓴다. `owner_user_id` 는 `COMPANY` 에만 있다.
- `content_rejections.content_type` 은 운영 DB 에서 `enum('JOB','BOOTCAMP')` 다. 2단계 배포 전에 `ACTIVITY` 를 더하는 `ALTER` 를 실행해야
  한다. 안 하면 반려할 때 실패한다. 광고와 이벤트 테이블의 종류 열은 `varchar` 라 바꾸지 않아도 된다.
- 운영은 `ddl-auto=none` 이라 배포 전에 위 `ALTER` 와 새 테이블의 `CREATE` SQL 을 먼저 실행해야 한다.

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

## 10. 4단계

| 기능             | 바꿀 것                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 북마크           | 부트캠프 북마크와 같은 계약. 중복 등록은 409 `ACTIVITY_BOOKMARK_ALREADY_EXISTS`. 목록과 상세 응답에 `bookmarked`(Boolean), `bookmarkCount`(Long)를 더한다 |
| 공모전 팀원 모집 | 모집글에 선택 값 `activityId` 를 더하고, `GET /api/v1/recruitment-posts` 에 `activityId` 조건을 더한다                                                    |

## 11. 정해야 할 것

| 질문                                              | 이 문서의 제안                                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 링커리어 자료를 운영에 쓸지                       | 정하지 않았다. 약관과 데이터베이스권 검토가 끝나야 한다. 수집 API 를 열기 전에 정한다                                               |
| 수집을 누가 하는지                                | 정하지 않았다. 지금은 웹 서버가 3시간마다 수집해 자체 DB 에 넣는다. 4장 API 는 누가 불러도 같다                                     |
| `지역 제한없음` 인 글을 다른 지역 필터에도 보일지 | 보이지 않는다. 지역이 있는 74건 중 60건이 여기 해당해, 보이지 않으면 지역별 결과가 적다                                             |
| 상금 이상값을 어떻게 할지                         | 정하지 않았다. 원문이 만원 단위로 650000(65억원)인 공모전이 1건 있어 원문의 단위 실수로 의심된다. 수집하는 쪽에서 상한을 둘 수 있다 |
| 관리자가 글 내용을 고치는 API 가 필요한지         | 넣지 않았다. 목록, 상세, 숨김, 삭제만 넣었다. 필요하면 부트캠프의 `PATCH`, `PUT` 과 같게 만든다                                     |
| 관리자가 기업 대신 올리는 API 가 필요한지         | 넣지 않았다. 필요하면 `/api/v1/admin/company-members/{userId}/activities` 로 부트캠프와 같게 만든다                                 |
| 대외활동 상세에도 광고 자리를 둘지                | 넣지 않았다. 목록의 배너와 카드 두 자리만 넣었다                                                                                    |
| 기업이 올린 글을 목록 맨 앞에 둘지                | 앞에 두지 않는다. 부트캠프에는 우선 노출 설정이 있다                                                                                |
