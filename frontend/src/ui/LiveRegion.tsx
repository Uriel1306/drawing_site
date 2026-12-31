import { useAnnouncement } from './announcer';

/** Rendered once in the page and once in every dialog: an open modal silences regions outside it. */
export function LiveRegion() {
  const { id, text } = useAnnouncement();
  return (
    <div aria-live="polite" className="sr-only">
      <span key={id}>{text}</span>
    </div>
  );
}
