import { frameSwatch } from './frame-swatch';

/** The ring takes the text colour, so every frame stands out on both the plain and the selected tile. */
export function FrameSwatch({ label }: { label: string }) {
  const color = frameSwatch(label);
  return (
    <span
      aria-hidden="true"
      style={color ? { backgroundColor: color } : undefined}
      className={`size-5 shrink-0 rounded-full border border-current ${color ? '' : 'hatch'}`}
    />
  );
}
