import type { Outcome } from "../lib/errors";
import StatusBadge from "./StatusBadge";

export interface LogEntry {
  id: number;
  time: Date;
  /** whose key authorized the operation, or "(no signature)" */
  actor: string;
  action: string;
  outcome: Outcome;
  detail: string;
  txHash?: string;
  block?: number;
  /** R12: which RPC endpoint the transaction went through */
  via?: string;
}

/** App requirement 7: the result of every tested operation – SUCCESS or REJECTED / FAILED. */
export default function OperationLog({ entries, onClear }: { entries: LogEntry[]; onClear: () => void }) {
  return (
    <section className="card">
      <div className="row spread">
        <h2>Operation results</h2>
        {entries.length > 0 && (
          <button className="secondary" onClick={onClear}>
            Clear
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="muted">No operations yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Time</th>
              <th>As</th>
              <th>Operation</th>
              <th>Result</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className={`log-${e.outcome.toLowerCase()}`}>
                <td>{e.id}</td>
                <td>{e.time.toLocaleTimeString()}</td>
                <td>{e.actor}</td>
                <td>
                  <code>{e.action}</code>
                </td>
                <td>
                  <StatusBadge status={e.outcome} />
                </td>
                <td>
                  {e.detail}
                  {e.txHash && (
                    <div className="muted small">
                      tx <code title={e.txHash}>{e.txHash.slice(0, 10)}…</code> · block {e.block}
                      {e.via && ` · via ${e.via}`}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
