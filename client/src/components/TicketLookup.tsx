import { useEffect, useState } from "react";
import type { Contract } from "ethers";
import { contractInterface, readTicket, type Concert, type Ticket } from "../lib/chain";
import { decodeError, type Outcome } from "../lib/errors";
import { parseId } from "../lib/format";
import StatusBadge from "./StatusBadge";

interface Props {
  contract: Contract;
  concerts: Concert[];
  /** Changes after every operation – used to keep the shown ticket up to date. */
  tickets: Ticket[];
  nameOf: (address: string) => string;
  onRead: (action: string, outcome: Outcome, detail: string) => void;
}

/** R2 / T2: read the current owner and status of any ticket straight from the contract. */
export default function TicketLookup({ contract, concerts, tickets, nameOf, onRead }: Props) {
  const [input, setInput] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = parseId(input);

  // Re-read the shown ticket after each operation so the panel never shows a stale owner/status.
  const shownId = ticket?.id;
  useEffect(() => {
    if (shownId === undefined) return;
    readTicket(contract, shownId).then(setTicket, () => undefined);
  }, [tickets, contract, shownId]);

  async function lookup() {
    if (id === null) return;
    setTicket(null);
    setError(null);
    try {
      const t = await readTicket(contract, id);
      setTicket(t);
      onRead(`getTicket(#${id})`, "SUCCESS", `owner ${nameOf(t.owner)}, status ${t.status}`);
    } catch (e) {
      const { outcome, message } = decodeError(e, contractInterface, nameOf);
      setError(message);
      onRead(`getTicket(#${id})`, outcome, message);
    }
  }

  const concert = ticket && concerts.find((c) => c.id === ticket.concertId);

  return (
    <section className="card">
      <h2>Ticket lookup (R2)</h2>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ticket id, e.g. 1" />
        <button disabled={id === null}>Read</button>
      </form>

      {ticket && (
        <dl className="details">
          <dt>Ticket</dt>
          <dd>#{ticket.id.toString()}</dd>
          <dt>Owner</dt>
          <dd>
            <strong>{nameOf(ticket.owner)}</strong> <code>{ticket.owner}</code>
          </dd>
          <dt>Status</dt>
          <dd>
            <StatusBadge status={ticket.status} />
          </dd>
          <dt>Concert</dt>
          <dd>{concert ? `#${concert.id} ${concert.artist} – ${concert.name}` : `#${ticket.concertId}`}</dd>
        </dl>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
