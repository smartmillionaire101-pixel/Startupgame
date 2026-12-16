/** The phone's Capital app: exits, the stock market, your wealth and the allocator paths. */
import { CapitalHub } from '../../screens/Capital';
import type { PhoneCtx } from '../shared';

export function CapitalApp(_: { ctx: PhoneCtx }) {
  return (
    <div className="phone-stack">
      <CapitalHub />
    </div>
  );
}
