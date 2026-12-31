import { FULFILLMENT_LABELS, type FulfillmentStatus } from '@shira/shared';

/** A small square that fills up like a drawing: empty when new, shaded while in work, solid when ready. */
const FILL: Record<FulfillmentStatus, string> = {
  new: 'border-ink',
  awaiting_approval: 'border-dashed border-ink',
  in_progress: 'hatch border-ink',
  ready_for_pickup: 'border-ink bg-ink',
  completed: 'border-control bg-control',
  cancelled: 'border-current bg-[linear-gradient(to_top_left,transparent_46%,currentColor_46%_54%,transparent_54%)]',
};

export const StatusMark = ({ status }: { status: FulfillmentStatus }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span aria-hidden="true" className={`size-3 shrink-0 border ${FILL[status]}`} />
    {FULFILLMENT_LABELS[status]}
  </span>
);
