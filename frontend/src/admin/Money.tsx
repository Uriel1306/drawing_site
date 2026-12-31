import { Ltr } from '../ui/BidiText';
import { formatIls } from './format';

/** An amount with thousands separators, kept intact inside Hebrew text. */
export const Money = ({ ils }: { ils: number }) => <Ltr>{formatIls(ils)}</Ltr>;
