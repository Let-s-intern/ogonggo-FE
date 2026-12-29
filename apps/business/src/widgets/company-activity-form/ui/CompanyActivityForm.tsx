'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createMyActivity, getMyActivity, replaceMyActivity } from '@ogonggo/api';
import { Button, Callout } from '@ogonggo/ui';
import { trackBiz } from '@/shared/analytics/bizEvents';
import { formatDraftSavedAt } from '@/shared/lib/companyPostDraft';
import {
  findExpiredImages,
  IMAGE_EXPIRED_MESSAGE,
  imagesToClearAfterRejection,
  isImageAssetNotAvailable,
  useExpiredImageFields,
} from '@/shared/lib/expiredImages';
import { useCompanyPostDraft } from '@/shared/lib/useCompanyPostDraft';
import { DraftRestoreCallout } from '@/shared/ui/DraftRestoreCallout';
import { FloatingActionBar } from '@/shared/ui/FloatingActionBar';
import { FormRichTextField } from '@/shared/ui/FormRichTextField';
import { FormSection } from '@/shared/ui/FormSection';
import { companyPostCopy } from '@/widgets/company-posts';
import { validateActivity } from '../model/validate';
import {
  EMPTY_COMPANY_ACTIVITY_VALUES,
  toCompanyActivityRequest,
  toCompanyActivityValues,
  type CompanyActivityFormValues,
} from '../model/values';
import { ActivityApplySettingsSection } from './ActivityApplySettingsSection';
import { ActivityBasicInfoSection } from './ActivityBasicInfoSection';

type ImageKey = 'logoUrl' | 'representativeImageUrl';

const LOAD_ERROR = '글을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';

const imagesOf = (values: CompanyActivityFormValues): Record<ImageKey, string> => ({
  logoUrl: values.logoUrl,
  representativeImageUrl: values.representativeImageUrl,
});

/**
 * 대외활동·공모전 작성·수정 폼. 부트캠프 폼(`widgets/company-bootcamp-form`)과 같은 3 단이고 한 폼에서 종류를 고른다.
 *
 * 등록과 수정 모두 검수 대기로 들어가고 승인되면 게시된다(`docs/activities-api-spec.md` 5장). 따로 게시를 요청하지 않는다.
 * 새 글의 `임시저장` 은 이 브라우저에만 저장한다(`shared/lib/companyPostDraft.ts`). 이미 등록한 글은 저장하면 다시 검수를
 * 받으므로 임시저장이 없다.
 */
export function CompanyActivityForm({ activityId }: { activityId?: number }) {
  const router = useRouter();
  const isNew = activityId === undefined;
  const [values, setValues] = useState<CompanyActivityFormValues>(EMPTY_COMPANY_ACTIVITY_VALUES);
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>(isNew ? 'ready' : 'loading');
  const [pending, setPending] = useState(false);
  const [openSteps, setOpenSteps] = useState<readonly number[]>([1, 2, 3]);
  const [formError, setFormError] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const expiredImages = useExpiredImageFields<ImageKey>();

  /** 만료된 업로드 이미지 칸을 비우고 다시 올리라고 표시한다. */
  const clearExpired = (keys: ImageKey[]) => {
    if (keys.length === 0) {
      return;
    }
    setValues((previous) => ({
      ...previous,
      ...Object.fromEntries(keys.map((key) => [key, ''])),
    }));
    expiredImages.mark(keys);
    setOpenSteps((previous) => (previous.includes(1) ? previous : [...previous, 1]));
  };

  const draft = useCompanyPostDraft({
    kind: 'activities',
    enabled: isNew,
    values,
    emptyValues: EMPTY_COMPANY_ACTIVITY_VALUES,
    onRestore: (saved) => {
      const restored = { ...EMPTY_COMPANY_ACTIVITY_VALUES, ...saved };
      setValues(restored);
      void findExpiredImages(imagesOf(restored)).then(clearExpired);
    },
  });

  useEffect(() => {
    if (activityId === undefined) {
      return;
    }
    let active = true;
    setLoad('loading');
    getMyActivity(activityId)
      .then((activity) => {
        if (!active) {
          return;
        }
        if (!activity) {
          setLoad('error');
          return;
        }
        setValues(toCompanyActivityValues(activity));
        setPublished(activity.publicationStatus === 'PUBLISHED');
        setLoad('ready');
      })
      .catch(() => {
        if (active) {
          setLoad('error');
        }
      });
    return () => {
      active = false;
    };
  }, [activityId]);

  const change = (patch: Partial<CompanyActivityFormValues>) => {
    setValues((previous) => ({ ...previous, ...patch }));
    expiredImages.onChanged(patch);
  };

  const section = (step: number) => ({
    name: 'company-activity-form',
    step,
    open: openSteps.includes(step),
    onToggle: () =>
      setOpenSteps((previous) =>
        previous.includes(step) ? previous.filter((item) => item !== step) : [...previous, step],
      ),
  });

  const saveDraft = () =>
    setFormError(
      draft.saveNow() ? null : '임시저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.',
    );

  const submit = async () => {
    if (pending) {
      return;
    }
    const invalid = validateActivity(values);
    setFormError(invalid);
    if (invalid) {
      return;
    }
    setPending(true);
    try {
      const request = toCompanyActivityRequest(values);
      if (activityId === undefined) {
        await createMyActivity(request);
        trackBiz('biz_post_submit', {
          biz_post_type: values.type === 'CONTEST' ? 'contest' : 'activity',
        });
        draft.clear();
      } else {
        await replaceMyActivity(activityId, request);
      }
      router.push('/mypage/company/posts/activities');
    } catch (error) {
      if (isImageAssetNotAvailable(error)) {
        clearExpired(await imagesToClearAfterRejection(imagesOf(values)));
        setFormError(IMAGE_EXPIRED_MESSAGE);
      } else {
        setFormError('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      }
      setPending(false);
    }
  };

  // 읽지 못했을 때 빈 폼을 보이면 자기 글을 빈 값으로 덮어쓸 수 있다.
  if (load !== 'ready') {
    return (
      <p className="py-16 text-center text-sm text-gray-500">
        {load === 'loading' ? '불러오는 중입니다.' : LOAD_ERROR}
      </p>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4 pb-36 md:pb-0"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {draft.offeredSavedAt ? (
        <DraftRestoreCallout
          savedAt={draft.offeredSavedAt}
          onRestore={draft.restore}
          onDiscard={draft.discard}
        />
      ) : null}
      {published ? <Callout tone="warning">{companyPostCopy.edit.publishedNotice}</Callout> : null}

      <FormSection
        {...section(1)}
        title="기본 정보"
        description="종류를 고르고 기본 정보를 입력해 주세요"
      >
        <ActivityBasicInfoSection
          values={values}
          onChange={change}
          typeLocked={!isNew}
          imageNotice={expiredImages.messageOf}
        />
      </FormSection>

      <FormSection
        {...section(2)}
        title="상세 내용"
        description="활동 내용과 심사 방법을 자세히 적어 주세요"
      >
        <FormRichTextField
          id="company-activity-content"
          label="상세 내용"
          required
          rows={12}
          value={values.content}
          onChange={(content) => change({ content })}
          placeholder="소개, 지원 자격, 일정, 제출물, 심사 기준 등을 자유롭게 작성해 주세요."
        />
      </FormSection>

      <FormSection {...section(3)} title="접수 설정" description="접수 기간과 방법을 설정해 주세요">
        <ActivityApplySettingsSection values={values} onChange={change} />
      </FormSection>

      <FloatingActionBar
        error={formError}
        status={
          draft.savedAt
            ? `이 브라우저에 임시저장했어요 · ${formatDraftSavedAt(draft.savedAt)}`
            : undefined
        }
      >
        {isNew ? (
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={saveDraft}
            className="flex-1 md:w-36 md:flex-none"
          >
            임시저장
          </Button>
        ) : null}
        <Button type="submit" disabled={pending} className="flex-[2] md:w-44 md:flex-none">
          {isNew ? '등록하기' : '수정하기'}
        </Button>
      </FloatingActionBar>
    </form>
  );
}
