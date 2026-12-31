import type { ReactNode } from 'react';
import { splitNumericRuns } from '@shira/shared';

/** Keeps a price, phone, email, order number or file name intact inside Hebrew text. */
export const Ltr = ({ children }: { children: ReactNode }) => (
  <bdi dir="ltr" className="whitespace-nowrap tabular-nums">
    {children}
  </bdi>
);

/** Hebrew text from the config or the content files, with its numbers isolated. */
export const BidiText = ({ children }: { children: string }) =>
  splitNumericRuns(children).map((run, index) => (run.numeric ? <Ltr key={index}>{run.text}</Ltr> : run.text));

export const Price = ({ ils }: { ils: number }) => <Ltr>₪{ils}</Ltr>;
