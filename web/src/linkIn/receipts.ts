// Sending sites of locally kept games, including links received before import fingerprints.
import { localJson } from '../imported/localJson';
import type { Mode } from './protocol';

interface Received {
  origin: string;
  mode: Mode;
  at: number;
}

const receipts = localJson<Record<string, Received>>('gm-received', () => ({}));
export const receivedGames = () => receipts.read();

export function rememberReceipt(id: string, receipt: Received): void {
  receipts.write({ ...receivedGames(), [id]: receipt });
}
