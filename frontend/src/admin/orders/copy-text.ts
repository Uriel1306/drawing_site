interface CopyTools {
  /** Missing on plain http, for example when the site is opened from a phone on the home network. */
  clipboard: { writeText: (text: string) => Promise<void> } | undefined;
  legacy: (text: string) => boolean;
}

function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.className = 'sr-only';
  const active = document.activeElement;
  document.body.append(area);
  area.select();
  try {
    return document.execCommand('copy');
  } finally {
    area.remove();
    if (active instanceof HTMLElement) active.focus();
  }
}

/** False when the browser refuses; the caller then shows the text so it can be copied by hand. */
export async function copyText(
  text: string,
  { clipboard, legacy }: CopyTools = { clipboard: navigator.clipboard as CopyTools['clipboard'], legacy: legacyCopy },
): Promise<boolean> {
  try {
    if (clipboard) {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission refused: try the old way.
  }
  try {
    return legacy(text);
  } catch {
    return false;
  }
}
