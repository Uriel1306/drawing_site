import { Ltr } from '../ui/BidiText';
import { IconButton } from '../ui/Button';
import { MinusIcon, PlusIcon } from '../ui/icons';

interface FigureStepperProps {
  value: number;
  max: number;
  onChange: (value: number) => void;
}

/** The customer counts the figures; nothing is detected automatically (SPEC §5). */
export function FigureStepper({ value, max, onChange }: FigureStepperProps) {
  return (
    <div role="group" aria-labelledby="figures-label" aria-describedby="figures-hint" className="inline-flex items-center rounded-sm border border-control bg-surface">
      <IconButton label="פחות דמות אחת" disabled={value <= 1} onClick={() => onChange(value - 1)} className="min-h-13 min-w-13">
        <MinusIcon />
      </IconButton>
      <output aria-live="polite" className="min-w-10 text-center text-xl font-bold">
        <Ltr>{value}</Ltr>
      </output>
      <IconButton label="עוד דמות אחת" disabled={value >= max} onClick={() => onChange(value + 1)} className="min-h-13 min-w-13">
        <PlusIcon />
      </IconButton>
    </div>
  );
}
