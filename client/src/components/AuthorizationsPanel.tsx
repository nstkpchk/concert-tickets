import { useState } from "react";
import { HOLDER_NAMES, type HolderName } from "../lib/keystore";
import { describeAuthorization, type Authorization } from "../lib/signing";
import { parseId } from "../lib/format";

interface Props {
  authorizations: Authorization[];
  busy: boolean;
  /** T8: sends the stored operation and signature again, byte for byte */
  onResubmit: (a: Authorization) => void;
  /** R13: two authorizations for the same nonce, neither of them sent */
  onPrepareConflicting: (ticketId: bigint, first: HolderName, second: HolderName) => void;
  /** R13 / T13: true when a prepared pair is waiting to be sent */
  canRace: boolean;
  /** sends both prepared authorizations, via RPC 1 and RPC 2 */
  onRace: () => void;
}

/** Every signature made in this app, kept with the exact operation it authorizes. */
export default function AuthorizationsPanel(p: Props) {
  const [ticketId, setTicketId] = useState("");
  const [first, setFirst] = useState<HolderName>("Bob");
  const [second, setSecond] = useState<HolderName>("Charlie");
  const id = parseId(ticketId);

  return (
    <section className="card">
      <h2>Signed authorizations (R8)</h2>

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          if (id !== null) p.onPrepareConflicting(id, first, second);
        }}
      >
        <h3>Prepare two conflicting authorizations (same nonce)</h3>
        <p className="muted small">
          Both signed by the ticket's current owner for its current nonce, neither of them sent (for T13).
        </p>
        <label>
          Ticket id <input value={ticketId} onChange={(e) => setTicketId(e.target.value)} placeholder="e.g. 5" />
        </label>
        <label>
          To (first)
          <select value={first} onChange={(e) => setFirst(e.target.value as HolderName)}>
            {HOLDER_NAMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          To (second)
          <select value={second} onChange={(e) => setSecond(e.target.value as HolderName)}>
            {HOLDER_NAMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button disabled={p.busy || id === null || first === second}>Sign both (do not send)</button>
        {p.canRace && (
          <button type="button" onClick={p.onRace} disabled={p.busy}>
            Send both via RPC 1 and RPC 2 (T13)
          </button>
        )}
      </form>

      {p.authorizations.length === 0 ? (
        <p className="muted">Nothing signed yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Operation</th>
              <th>Signed by</th>
              <th>Signature</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {p.authorizations.map((a) => (
              <tr key={a.id}>
                <td>{a.id}</td>
                <td>
                  <code>{describeAuthorization(a)}</code>
                </td>
                <td>{a.signerName}</td>
                <td>
                  <code title={a.signature}>{a.signature.slice(0, 14)}…</code>
                </td>
                <td>
                  <button onClick={() => p.onResubmit(a)} disabled={p.busy}>
                    Send again
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
