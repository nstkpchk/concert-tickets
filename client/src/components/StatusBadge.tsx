import type { Status } from "../lib/chain";
import type { Outcome } from "../lib/errors";

export default function StatusBadge({ status }: { status: Status | Outcome }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{status}</span>;
}
