import type { Concert, Ticket } from "../lib/chain";
import { formatDate } from "../lib/format";
import StatusBadge from "./StatusBadge";

interface Props {
  tickets: Ticket[];
  concerts: Concert[];
  nameOf: (address: string) => string;
  onRefresh: () => void;
}

/** Current state of every ticket, read from the contract (app requirement 6). */
export default function TicketsTable({ tickets, concerts, nameOf, onRefresh }: Props) {
  const concertOf = (id: bigint) => concerts.find((c) => c.id === id);

  return (
    <section className="card">
      <div className="row spread">
        <h2>All tickets</h2>
        <button className="secondary" onClick={onRefresh}>
          Refresh
        </button>
      </div>

      {tickets.length === 0 ? (
        <p className="muted">No tickets yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Id</th>
              <th>Concert</th>
              <th>Owner</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => {
              const c = concertOf(t.concertId);
              return (
                <tr key={t.id.toString()}>
                  <td>#{t.id.toString()}</td>
                  <td>
                    {c ? `${c.artist} – ${c.name}` : `#${t.concertId}`}
                    {c && <div className="muted small">{formatDate(c.date)}</div>}
                  </td>
                  <td title={t.owner}>{nameOf(t.owner)}</td>
                  <td>
                    <StatusBadge status={t.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
