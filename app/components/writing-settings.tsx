"use client";

import { WRITING_SIZE, WRITING_SPACING } from "../../desktop/writing-preferences.mjs";
import {
  DEFAULT_WRITING_PREFERENCES,
  writingColors,
  type WritingPreferences,
} from "../settings/writing-preferences";

export function WritingSettings({ preferences, onChange, dark }: {
  preferences: WritingPreferences;
  onChange: (preferences: WritingPreferences) => void;
  dark: boolean;
}) {
  const colors = writingColors(preferences, dark);
  const fontSize = preferences.fontSize ?? 12;
  const { lineHeight } = preferences;
  const reset = !preferences.color && !preferences.background && !preferences.fontSize &&
    lineHeight === DEFAULT_WRITING_PREFERENCES.lineHeight;

  return (
    <section className="settings-card writing-settings" aria-labelledby="writing-settings-title">
      <div className="writing-settings-header">
        <div className="settings-card-heading">
          <h3 id="writing-settings-title">صفحهٔ نوشتن</h3>
          <p>این تغییرات فقط هنگام نوشتن دیده می‌شوند و در فایل و خروجی اثری ندارند.</p>
        </div>
        <button type="button" disabled={reset} onClick={() => onChange(DEFAULT_WRITING_PREFERENCES)}>
          بازگشت به پیش‌فرض
        </button>
      </div>
      <div className="writing-settings-grid">
        {(["background", "color"] as const).map(key => {
          const label = key === "background" ? "رنگ پس‌زمینهٔ صفحه" : "رنگ متن";
          return (
            <div className="writing-color" key={key}>
              <label>
                <input type="color" aria-label={label} value={colors[key]}
                  onChange={event => onChange({ ...preferences, [key]: event.currentTarget.value })} />
                <span>{label}<bdi dir="ltr">{colors[key].toUpperCase()}</bdi></span>
              </label>
              <button type="button" aria-label={`انتخاب خودکار ${label}`}
                disabled={!preferences[key]} onClick={() => onChange({ ...preferences, [key]: null })}>
                خودکار
              </button>
            </div>
          );
        })}
        <label className="writing-slider">
          <span>اندازهٔ متن</span>
          <span>{fontSize.toLocaleString("fa-IR")} پیکسل</span>
          <input type="range" dir="ltr" aria-label="اندازهٔ متن" {...WRITING_SIZE}
            aria-valuetext={`${fontSize.toLocaleString("fa-IR")} پیکسل`} value={fontSize}
            onChange={event => onChange({ ...preferences, fontSize: event.currentTarget.valueAsNumber })} />
        </label>
        <label className="writing-slider">
          <span>فاصلهٔ بین خطوط</span>
          <span>{lineHeight.toLocaleString("fa-IR")} برابر</span>
          <input type="range" dir="ltr" aria-label="فاصلهٔ بین خطوط" {...WRITING_SPACING}
            aria-valuetext={`${lineHeight.toLocaleString("fa-IR")} برابر`} value={lineHeight}
            onChange={event => onChange({ ...preferences, lineHeight: event.currentTarget.valueAsNumber })} />
        </label>
      </div>
      <div className="writing-preview" role="group" aria-label="پیش‌نمایش صفحهٔ نوشتن"
        style={{ backgroundColor: colors.background, color: colors.color, fontSize, lineHeight }}>
        اولین جمله را که نوشتم، باران بند آمده بود.<br />
        پنجره را باز کردم و صدای شهر به اتاق برگشت.
      </div>
      {colors.warn && (
        <p role="status">رنگ متن و صفحه به هم نزدیک‌اند. برای خوانایی بیشتر، یکی را روی «خودکار» بگذارید.</p>
      )}
    </section>
  );
}
