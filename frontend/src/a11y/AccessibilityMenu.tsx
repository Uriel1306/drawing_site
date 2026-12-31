import { useOverlay } from '../overlay/useOverlay';
import { announce } from '../ui/announcer';
import { Button, ButtonLink, IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { AccessibilityIcon, CloseIcon } from '../ui/icons';
import { DEFAULT_PREFERENCES, setPreferences, TEXT_SIZES, usePreferences, type Preferences } from './preferences';

const SIZE_LABELS: Record<Preferences['textSize'], string> = { normal: 'רגיל', large: 'גדול', 'x-large': 'גדול מאוד' };

const SWITCHES: { key: Exclude<keyof Preferences, 'textSize'>; label: string }[] = [
  { key: 'contrast', label: 'ניגודיות גבוהה' },
  { key: 'grayscale', label: 'גווני אפור' },
  { key: 'underlineLinks', label: 'קו תחתון לקישורים' },
  { key: 'pauseMotion', label: 'עצירת אנימציות' },
];

const rowClass =
  'flex min-h-12 cursor-pointer items-center gap-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink';

/** Display settings, applied at once and kept in this browser only. */
export function AccessibilityMenu() {
  const menu = useOverlay('accessibility');
  const preferences = usePreferences();

  return (
    <>
      <IconButton label="הגדרות נגישות" aria-haspopup="dialog" onClick={() => menu.open('main')}>
        <AccessibilityIcon />
      </IconButton>
      <Dialog
        open={menu.id !== null}
        onClose={menu.close}
        labelledBy="accessibility-title"
        className="ms-auto me-0 mt-0 mb-auto max-h-dvh w-full max-w-none overflow-y-auto sm:max-w-96"
      >
        <div className="page-gutter pt-[env(safe-area-inset-top)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex min-h-14 items-center justify-between">
            <h2 id="accessibility-title" className="text-xl font-bold">
              הגדרות נגישות
            </h2>
            <IconButton label="סגירת הגדרות הנגישות" onClick={menu.close}>
              <CloseIcon />
            </IconButton>
          </div>

          <fieldset className="border-t border-hairline pt-4">
            <legend className="float-start mb-2 w-full font-semibold">גודל טקסט</legend>
            <div className="clear-both grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
              {TEXT_SIZES.map((size) => (
                <label
                  key={size}
                  className="flex min-h-12 cursor-pointer items-center justify-center rounded-sm border border-control bg-surface px-2 text-center has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
                >
                  <input
                    type="radio"
                    name="text-size"
                    value={size}
                    checked={preferences.textSize === size}
                    onChange={() => setPreferences({ ...preferences, textSize: size })}
                    className="sr-only"
                  />
                  {SIZE_LABELS[size]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-4 border-t border-hairline pt-2">
            {SWITCHES.map(({ key, label }) => (
              <label key={key} className={rowClass}>
                <input
                  type="checkbox"
                  name={key}
                  checked={preferences[key]}
                  onChange={(event) => setPreferences({ ...preferences, [key]: event.target.checked })}
                  className="size-6 shrink-0 accent-ink"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="mt-4 grid gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setPreferences(DEFAULT_PREFERENCES);
                announce('הגדרות הנגישות אופסו');
              }}
            >
              איפוס ההגדרות
            </Button>
            <ButtonLink variant="secondary" to="/accessibility" replace>
              הצהרת נגישות
            </ButtonLink>
          </div>
        </div>
      </Dialog>
    </>
  );
}
