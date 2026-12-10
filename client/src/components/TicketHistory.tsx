import { useState } from "react";
import type { Chain } from "../lib/chain";
import { parseId } from "../lib/format";
import { readHistory, type HistoryEntry } from "../lib/history";

interface Props {
  chain: Chain;
  nameOf: (address: string) => string;
}

/** R9 / T9: every ISSUE / TRANSFER / REDEEM of one ticket, oldest first. */
export default function TicketHistory({ chain, nameOf }: Props) {
  const [input, setInput] = useState("");
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = parseId(input);

  async function load() {
    if (id === null) return;
    setError(null);
    try {
      setEntries(await readHistory(chain.provider, chain.deployment.address, id, chain.deployment.deployBlock));
    } catch (e) {
      setEntries(null);
      setError((e as Error).message);
    }
  }

  return (
    <section className="card">
      <h2>Ticket history (R9)</h2>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ticket id, e.g. 1" />
        <button disabled={id === null}>Show history</button>
      </form>
      {error && <p className="error">{error}</p>}
      {entries && (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Operation</th>
              <th>Ticket</th>
              <th>Previous owner</th>
              <th>Recipient</th>
              <th>Block</th>
              <th>Operation id (txHash:logIndex)</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => (
              <tr key={e.opId}>
                <td>{i + 1}</td>
                <td>{e.type}</td>
                <td>#{e.ticketId.toString()}</td>
                <td>{e.from ? nameOf(e.from) : "–"}</td>
                <td>{e.to ? nameOf(e.to) : "–"}</td>
                <td>{e.block}</td>
                <td>
                  <code title={e.opId}>{`${e.opId.slice(0, 10)}…:${e.opId.split(":")[1]}`}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
