import { useEffect, useState } from "react";
import type { AuthorizeAs, Concert, Identity, UserName } from "../lib/chain";
import { parseId } from "../lib/format";

interface Props {
  identities: Identity[];
  concerts: Concert[];
  actor: UserName;
  busy: boolean;
  onCreateConcert: (artist: string, name: string, date: bigint) => void;
  onIssue: (concertId: bigint, to: string) => void;
  onTransfer: (ticketId: bigint, to: string, authorizeAs: AuthorizeAs) => void;
  onRedeem: (ticketId: bigint, authorizeAs: AuthorizeAs) => void;
}

/**
 * Transfer and redeem are available to every user on purpose: the contract (not the UI) decides
 * whether an operation is allowed. "Authorize with" exists for the same reason - it can send a
 * missing or foreign signature on purpose, so the rejection comes from the contract (T7).
 * Create concert / issue are shown only in the organizer tab: the contract authorizes them by the
 * sender, which is always the relayer (= organizer), so in a holder's tab they would succeed anyway.
 */
export default function OperationsPanel(p: Props) {
  const recipients = p.identities.filter((i) => i.name !== "Organizer" && i.address !== "");

  const [artist, setArtist] = useState("Dawid Podsiadło");
  const [concertName, setConcertName] = useState("Tour 2027");
  const [date, setDate] = useState("2027-06-12T20:00");

  const [issueConcert, setIssueConcert] = useState("");
  const [issueTo, setIssueTo] = useState("");

  const [transferId, setTransferId] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferAuth, setTransferAuth] = useState<AuthorizeAs>(p.actor);

  const [redeemId, setRedeemId] = useState("");
  const [redeemAuth, setRedeemAuth] = useState<AuthorizeAs>(p.actor);

  // follow the "Acting as" switch; it can still be overridden per operation
  useEffect(() => {
    setTransferAuth(p.actor);
    setRedeemAuth(p.actor);
  }, [p.actor]);

  // the recipient lists stay empty until the holders' keys exist
  useEffect(() => {
    if (recipients.length === 0) return;
    if (!recipients.some((i) => i.address === issueTo)) setIssueTo(recipients[0].address);
    if (!recipients.some((i) => i.address === transferTo)) setTransferTo((recipients[1] ?? recipients[0]).address);
  }, [p.identities]);

  const concertId = issueConcert || (p.concerts[0] ? p.concerts[0].id.toString() : "");
  const transferTicket = parseId(transferId);
  const redeemTicket = parseId(redeemId);

  return (
    <section className="card">
      <h2>Operations</h2>
      <p className="muted">
        Authorized by <strong>{p.actor}</strong>'s key; every transaction is sent by the relayer (the organizer
        account), which pays the gas – holders need no funds.
      </p>

      {p.actor === "Organizer" && (
          <>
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
              To <IdentitySelect identities={recipients} value={issueTo} onChange={setIssueTo} />
            </label>
            <button disabled={p.busy || !concertId || recipients.length === 0}>Issue</button>
          </form>
          </>
      )}

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          if (transferTicket !== null) p.onTransfer(transferTicket, transferTo, transferAuth);
        }}
      >
        <h3>Transfer ticket (R3, R7)</h3>
        <label>
          Ticket id <input value={transferId} onChange={(e) => setTransferId(e.target.value)} placeholder="e.g. 1" />
        </label>
        <label>
          To <IdentitySelect identities={recipients} value={transferTo} onChange={setTransferTo} />
        </label>
        <label>
          Authorize with
          <AuthorizationSelect identities={p.identities} value={transferAuth} onChange={setTransferAuth} />
        </label>
        <button disabled={p.busy || transferTicket === null || recipients.length === 0}>Transfer</button>
      </form>

      <form
        className="op"
        onSubmit={(e) => {
          e.preventDefault();
          if (redeemTicket !== null) p.onRedeem(redeemTicket, redeemAuth);
        }}
      >
        <h3>Redeem ticket (R5, R7)</h3>
        <label>
          Ticket id <input value={redeemId} onChange={(e) => setRedeemId(e.target.value)} placeholder="e.g. 1" />
        </label>
        <label>
          Authorize with
          <AuthorizationSelect identities={p.identities} value={redeemAuth} onChange={setRedeemAuth} />
        </label>
        <button disabled={p.busy || redeemTicket === null}>Redeem</button>
      </form>
    </section>
  );
}

function IdentitySelect(props: { identities: Identity[]; value: string; onChange: (address: string) => void }) {
  return (
    <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      {props.identities.length === 0 && <option value="">– no keys yet –</option>}
      {props.identities.map((i) => (
        <option key={i.name} value={i.address}>
          {i.name}
        </option>
      ))}
    </select>
  );
}

/** T7: "no signature" and "somebody else's signature" have to be one click away. */
function AuthorizationSelect(props: {
  identities: Identity[];
  value: AuthorizeAs;
  onChange: (value: AuthorizeAs) => void;
}) {
  return (
    <select value={props.value} onChange={(e) => props.onChange(e.target.value as AuthorizeAs)}>
      <option value="none">— no signature —</option>
      {props.identities.map((i) => (
        <option key={i.name} value={i.name} disabled={!i.unlocked}>
          signature of {i.name}
          {i.unlocked ? "" : " (locked)"}
        </option>
      ))}
    </select>
  );
}