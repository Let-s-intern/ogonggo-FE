'use client';

import { ACTIVITY_APPLICATION_METHOD_OPTIONS, type ActivityApplicationMethod } from '@ogonggo/api';
import { Checkbox, Field, Input } from '@ogonggo/ui';
import { DatePicker } from '@/shared/ui/DatePicker';
import { FormRadioGroup } from '@/shared/ui/FormRadioGroup';
import type { CompanyActivityFormValues } from '../model/values';

const MAX_URL_LENGTH = 2048;
const MAX_MANAGER_EMAIL_LENGTH = 320;

export interface ActivityApplySettingsSectionProps {
  values: CompanyActivityFormValues;
  onChange: (patch: Partial<CompanyActivityFormValues>) => void;
}

/** 3 단 접수 설정. 접수 방법에 따라 주소나 이메일 한 칸만 받는다. */
export function ActivityApplySettingsSection({
  values,
  onChange,
}: ActivityApplySettingsSectionProps) {
  return (
    <div>
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        <Field label="접수 시작일" htmlFor="company-activity-recruitment-start">
          <DatePicker
            id="company-activity-recruitment-start"
            value={values.recruitmentStartAt}
            onChange={(recruitmentStartAt) => onChange({ recruitmentStartAt })}
          />
        </Field>
        <Field
          label="접수 마감일"
          htmlFor="company-activity-recruitment-end"
          required={!values.alwaysOpen}
          hint={values.alwaysOpen ? undefined : '마감 시간은 23:59로 설정됩니다.'}
        >
          <DatePicker
            id="company-activity-recruitment-end"
            value={values.alwaysOpen ? '' : values.recruitmentEndAt}
            disabled={values.alwaysOpen}
            onChange={(recruitmentEndAt) => onChange({ recruitmentEndAt })}
          />
        </Field>
      </div>
      <div className="pb-4">
        <Checkbox
          checked={values.alwaysOpen}
          onChange={(alwaysOpen) => onChange({ alwaysOpen })}
          label="마감일 없이 상시 모집"
        />
      </div>

      <Field label="접수 방법" required>
        <FormRadioGroup
          name="company-activity-application-method"
          options={ACTIVITY_APPLICATION_METHOD_OPTIONS}
          value={values.applicationMethod}
          onChange={(method) =>
            onChange({ applicationMethod: method as ActivityApplicationMethod })
          }
        />
      </Field>

      {values.applicationMethod === 'EXTERNAL_PAGE' ? (
        <Field
          label="접수 페이지"
          htmlFor="company-activity-application-url"
          required
          hint="지원하기 버튼을 누르면 입력한 페이지로 이동합니다."
        >
          <Input
            id="company-activity-application-url"
            type="url"
            maxLength={MAX_URL_LENGTH}
            value={values.applicationUrl}
            onChange={(event) => onChange({ applicationUrl: event.target.value })}
            placeholder="https://"
          />
        </Field>
      ) : (
        <Field
          label="접수 이메일"
          htmlFor="company-activity-manager-email"
          required
          hint="입력한 이메일은 상세 화면에 그대로 보입니다."
        >
          <Input
            id="company-activity-manager-email"
            type="email"
            maxLength={MAX_MANAGER_EMAIL_LENGTH}
            value={values.managerEmail}
            onChange={(event) => onChange({ managerEmail: event.target.value })}
            placeholder="이메일을 입력해 주세요."
          />
        </Field>
      )}

      <Checkbox
        checked={values.agreedToPolicy}
        onChange={(agreedToPolicy) => onChange({ agreedToPolicy })}
        label={
          <>
            공고 등록에 필요한 정보 제공 및 운영 정책에 동의합니다.
            <span className="pl-0.5 text-error">*</span>
          </>
        }
      />
    </div>
  );
}
