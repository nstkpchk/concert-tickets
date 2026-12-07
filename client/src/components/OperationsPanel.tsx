import { useState } from "react";
import type { Concert, User, UserName } from "../lib/chain";
import { parseId } from "../lib/format";

interface Props {
  users: User[];
  concerts: Concert[];
  actor: UserName;
  busy: boolean;
  onCreateConcert: (artist: string, name: string, date: bigint) => void;
  onIssue: (concertId: bigint, to: string) => void;
  onTransfer: (ticketId: bigint, to: string) => void;
  onRedeem: (ticketId: bigint) => void;
}

/**
 * All operations are available to every user on purpose:
 * the contract (not the UI) decides whether an operation is allowed.
 */
export default function OperationsPanel(p: Props) {
  const recipients = p.users.filter((u) => u.name !== "Organizer");

  const [artist, setArtist] = useState("Dawid Podsiadło");
  const [concertName, setConcertName] = useState("Tour 2027");
  const [date, setDate] = useState("2027-06-12T20:00");

  const [issueConcert, setIssueConcert] = useState("");
  const [issueTo, setIssueTo] = useState(recipients[0]?.address ?? "");

  const [transferId, setTransferId] = useState("");
  const [transferTo, setTransferTo] = useState(recipients[1]?.address ?? "");

  const [redeemId, setRedeemId] = useState("");

  const concertId = issueConcert || (p.concerts[0] ? p.concerts[0].id.toString() : "");
  const transferTicket = parseId(transferId);
  const redeemTicket = parseId(redeemId);

  return (
    <section className="card">
      <h2>Operations</h2>
      <p className="muted">
        Sent as <strong>{p.actor}</strong>.
      </p>

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          p.onCreateConcert(artist, concertName, BigInt(Math.floor(new Date(date).getTime() / 1000)));
        }}
      >
        <h3>Create concert</h3>
        <label>
          Artist <input value={artist} onChange={(e) => setArtist(e.target.value)} required />
        </label>
        <label>
          Name <input value={concertName} onChange={(e) => setConcertName(e.target.value)} required />
        </label>
        <label>
          Date <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <button disabled={p.busy}>Create concert</button>
      </form>

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          p.onIssue(BigInt(concertId), issueTo);
        }}
      >
        <h3>Issue ticket (R1)</h3>
        <label>
          Concert
          <select value={concertId} onChange={(e) => setIssueConcert(e.target.value)} required>
            {p.concerts.length === 0 && <option value="">– create a concert first –</option>}
            {p.concerts.map((c) => (
              <option key={c.id} value={c.id.toString()}>
                #{c.id.toString()} {c.artist} – {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          To <UserSelect users={recipients} value={issueTo} onChange={setIssueTo} />
        </label>
        <button disabled={p.busy || !concertId}>Issue</button>
      </form>

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          if (transferTicket !== null) p.onTransfer(transferTicket, transferTo);
        }}
      >
        <h3>Transfer ticket (R3)</h3>
        <label>
          Ticket id <input value={transferId} onChange={(e) => setTransferId(e.target.value)} placeholder="e.g. 1" />
        </label>
        <label>
          To <UserSelect users={p.users} value={transferTo} onChange={setTransferTo} />
        </label>
        <button disabled={p.busy || transferTicket === null}>Transfer</button>
      </form>

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          if (redeemTicket !== null) p.onRedeem(redeemTicket);
        }}
      >
        <h3>Redeem ticket (R5)</h3>
        <label>
          Ticket id <input value={redeemId} onChange={(e) => setRedeemId(e.target.value)} placeholder="e.g. 1" />
        </label>
        <button disabled={p.busy || redeemTicket === null}>Redeem</button>
      </form>
    </section>
  );
}

function UserSelect(props: { users: User[]; value: string; onChange: (address: string) => void }) {
  return (
    <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      {props.users.map((u) => (
        <option key={u.address} value={u.address}>
          {u.name}
        </option>
      ))}
    </select>
  );
}
