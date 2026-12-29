'use client';

import {
  ACTIVITY_BENEFIT_OPTIONS,
  ACTIVITY_FIELD_OPTIONS,
  ACTIVITY_ORGANIZATION_OPTIONS,
  ACTIVITY_TARGET_OPTIONS,
  ACTIVITY_TYPE_LABELS,
  enumOptions,
  type ActivityType,
} from '@ogonggo/api';
import { Field, Input } from '@ogonggo/ui';
import { CountedInput } from '@/shared/ui/CountedInput';
import { CoverImageField } from '@/shared/ui/CoverImageField';
import { DatePicker } from '@/shared/ui/DatePicker';
import { FormRadioGroup } from '@/shared/ui/FormRadioGroup';
import { FormSelect } from '@/shared/ui/FormSelect';
import { LogoUploadField } from '@/shared/ui/LogoUploadField';
import type { CompanyActivityFormValues } from '../model/values';
import { ChipSelectField } from './ChipSelectField';

const MAX_COMPANY_NAME_LENGTH = 150;
const MAX_TITLE_LENGTH = 255;
const MAX_URL_LENGTH = 2048;

const TYPE_OPTIONS = Object.entries(ACTIVITY_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));
const REGION_OPTIONS = enumOptions('Region');
const ORGANIZATION_OPTIONS = [
  { value: '', label: '기관 유형을 선택해 주세요.' },
  ...ACTIVITY_ORGANIZATION_OPTIONS,
];

export interface ActivityBasicInfoSectionProps {
  values: CompanyActivityFormValues;
  onChange: (patch: Partial<CompanyActivityFormValues>) => void;
  /** 이미 등록한 글의 종류는 바꿀 수 없다. */
  typeLocked: boolean;
  /** 만료돼 다시 올려야 하는 이미지 칸의 안내(`shared/lib/expiredImages.ts`). */
  imageNotice: (key: 'logoUrl' | 'representativeImageUrl') => string | undefined;
}

/** 1 단 기본 정보. 종류를 바꾸면 종류마다 값이 다른 분야와 혜택을 비운다. */
export function ActivityBasicInfoSection({
  values,
  onChange,
  typeLocked,
  imageNotice,
}: ActivityBasicInfoSectionProps) {
  const contest = values.type === 'CONTEST';
  return (
    <div>
      <Field
        label="종류"
        required={!typeLocked}
        hint={typeLocked ? '등록한 뒤에는 종류를 바꿀 수 없어요.' : undefined}
      >
        {typeLocked ? (
          <p className="text-base text-gray-900">{ACTIVITY_TYPE_LABELS[values.type]}</p>
        ) : (
          <FormRadioGroup
            name="company-activity-type"
            options={TYPE_OPTIONS}
            value={values.type}
            onChange={(type) => onChange({ type: type as ActivityType, fields: [], benefits: [] })}
          />
        )}
      </Field>

      <Field label="주최사" htmlFor="company-activity-company-name" required>
        <div className="flex items-center gap-4">
          <LogoUploadField
            url={values.logoUrl}
            notice={imageNotice('logoUrl')}
            className="size-20"
            onUploaded={(image) => onChange({ logoUrl: image.url })}
            onClear={() => onChange({ logoUrl: '' })}
          />
          <CountedInput
            id="company-activity-company-name"
            value={values.companyName}
            maxLength={MAX_COMPANY_NAME_LENGTH}
            onChange={(event) => onChange({ companyName: event.target.value })}
            placeholder="주최사 이름을 입력해 주세요."
          />
        </div>
      </Field>

      <Field label="제목" htmlFor="company-activity-title" required>
        <CountedInput
          id="company-activity-title"
          value={values.title}
          maxLength={MAX_TITLE_LENGTH}
          onChange={(event) => onChange({ title: event.target.value })}
          placeholder={`${ACTIVITY_TYPE_LABELS[values.type]} 제목을 입력해 주세요.`}
        />
      </Field>

      <ChipSelectField
        label="분야"
        required
        options={ACTIVITY_FIELD_OPTIONS[values.type]}
        values={values.fields}
        onChange={(fields) => onChange({ fields })}
      />
      <ChipSelectField
        label="대상"
        options={ACTIVITY_TARGET_OPTIONS}
        values={values.targets}
        onChange={(targets) => onChange({ targets })}
      />
      {contest ? null : (
        <ChipSelectField
          label="활동 지역"
          options={REGION_OPTIONS}
          values={values.regions}
          onChange={(regions) => onChange({ regions })}
        />
      )}
      <ChipSelectField
        label="혜택"
        options={ACTIVITY_BENEFIT_OPTIONS[values.type]}
        values={values.benefits}
        onChange={(benefits) => onChange({ benefits })}
      />

      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {contest ? (
          <Field label="총상금 (원)" htmlFor="company-activity-prize">
            <Input
              id="company-activity-prize"
              type="number"
              min={1}
              value={values.prizeAmount}
              onChange={(event) => onChange({ prizeAmount: event.target.value })}
              placeholder="예: 5000000"
            />
          </Field>
        ) : (
          <>
            <Field label="활동 기간" htmlFor="company-activity-start">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <DatePicker
                    id="company-activity-start"
                    aria-label="활동 시작일"
                    className="px-3"
                    value={values.activityStartDate}
                    onChange={(activityStartDate) => onChange({ activityStartDate })}
                  />
                </div>
                <span className="shrink-0 text-sm text-gray-400">~</span>
                <div className="min-w-0 flex-1">
                  <DatePicker
                    aria-label="활동 종료일"
                    className="px-3"
                    value={values.activityEndDate}
                    onChange={(activityEndDate) => onChange({ activityEndDate })}
                  />
                </div>
              </div>
            </Field>
            <Field label="모집 인원" htmlFor="company-activity-capacity">
              <Input
                id="company-activity-capacity"
                type="number"
                min={1}
                value={values.capacity}
                onChange={(event) => onChange({ capacity: event.target.value })}
                placeholder="예: 20"
              />
            </Field>
          </>
        )}
        <Field label="기관 유형" htmlFor="company-activity-organization">
          <FormSelect
            id="company-activity-organization"
            label="기관 유형"
            options={ORGANIZATION_OPTIONS}
            value={values.organizationType}
            onChange={(organizationType) => onChange({ organizationType })}
          />
        </Field>
        <Field label="홈페이지" htmlFor="company-activity-homepage">
          <Input
            id="company-activity-homepage"
            type="url"
            maxLength={MAX_URL_LENGTH}
            value={values.homepageUrl}
            onChange={(event) => onChange({ homepageUrl: event.target.value })}
            placeholder="https://"
          />
        </Field>
      </div>

      <CoverImageField
        label="대표 이미지 (포스터)"
        value={values.representativeImageUrl}
        notice={imageNotice('representativeImageUrl')}
        onChange={(representativeImageUrl) => onChange({ representativeImageUrl })}
      />
    </div>
  );
}
