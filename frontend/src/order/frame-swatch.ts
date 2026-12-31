/** Colours for the frame labels in `site_config`. A frame the owner adds later simply has none yet. */
const SWATCHES = new Map([
  ['שחור', '#1c1c1c'],
  ['לבן', '#ffffff'],
  ['עץ', '#b98a57'],
]);

export const frameSwatch = (label: string): string | null => SWATCHES.get(label.trim()) ?? null;
