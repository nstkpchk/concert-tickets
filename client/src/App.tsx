import { useCallback, useEffect, useState } from "react";
import type { Contract, ContractTransactionReceipt, ContractTransactionResponse } from "ethers";
import {
  connectChain,
  contractInterface,
  readAllConcerts,
  readAllTickets,
  RPC_URL,
  type Chain,
  type Concert,
  type Ticket,
  type UserName,
} from "./lib/chain";
import { decodeError, type Outcome } from "./lib/errors";
import { shortAddress } from "./lib/format";
import UserSwitcher from "./components/UserSwitcher";
import OperationsPanel from "./components/OperationsPanel";
import TicketLookup from "./components/TicketLookup";
import TicketsTable from "./components/TicketsTable";
import OperationLog, { type LogEntry } from "./components/OperationLog";

export default function App() {
  const [chain, setChain] = useState<Chain | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [actor, setActor] = useState<UserName>("Organizer");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [blockNumber, setBlockNumber] = useState<number | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    connectChain().then(setChain, (e: Error) => setConnectError(e.message));
  }, []);

  const refresh = useCallback(async () => {
    if (!chain) return;
    const [t, c, b] = await Promise.all([
      readAllTickets(chain.contract),
      readAllConcerts(chain.contract),
      chain.provider.getBlockNumber(),
    ]);
    setTickets(t);
    setConcerts(c);
    setBlockNumber(b);
  }, [chain]);

  useEffect(() => {
    refresh().catch((e: Error) => setConnectError(e.message));
  }, [refresh]);

  /** Shows a known user's name instead of the raw address. */
  const nameOf = useCallback(
    (address: string) =>
      chain?.users.find((u) => u.address.toLowerCase() === address.toLowerCase())?.name ?? shortAddress(address),
    [chain],
  );

  const addLog = useCallback((entry: Omit<LogEntry, "id" | "time">) => {
    setLog((prev) => [{ ...entry, id: prev.length + 1, time: new Date() }, ...prev]);
  }, []);

  /**
   * Sends one transaction as the current user and records SUCCESS / REJECTED / FAILED.
   * The client never blocks an operation itself: every rejection comes from the contract.
   */
  const runOperation = useCallback(
    async (
      action: string,
      send: (c: Contract) => Promise<ContractTransactionResponse>,
      describe?: (receipt: ContractTransactionReceipt) => string,
    ) => {
      if (!chain) return;
      const user = chain.users.find((u) => u.name === actor)!;
      setBusy(true);
      try {
        const contract = chain.contract.connect(user.signer) as Contract;
        const tx = await send(contract);
        const receipt = (await tx.wait())!;
        addLog({
          actor,
          action,
          outcome: "SUCCESS",
          detail: describe?.(receipt) ?? "",
          txHash: receipt.hash,
          block: receipt.blockNumber,
        });
      } catch (e) {
        const { outcome, message } = decodeError(e, contractInterface, nameOf);
        addLog({ actor, action, outcome, detail: message });
      } finally {
        setBusy(false);
        await refresh().catch(() => undefined);
      }
    },
    [chain, actor, addLog, nameOf, refresh],
  );

  /** Reads an event emitted by the transaction, e.g. the new ticket id from `Issued`. */
  const eventArg = (receipt: ContractTransactionReceipt, event: string, arg: string) => {
    for (const l of receipt.logs) {
      const parsed = contractInterface.parseLog(l);
      if (parsed?.name === event) return parsed.args[arg];
    }
    return undefined;
  };

  const logRead = useCallback(
    (action: string, outcome: Outcome, detail: string) => addLog({ actor, action, outcome, detail }),
    [actor, addLog],
  );

  if (connectError) {
    return (
      <main className="app">
        <h1>Concert Tickets</h1>
        <div className="card error">
          <strong>Cannot connect:</strong> {connectError}
        </div>
      </main>
    );
  }
  if (!chain) {
    return (
      <main className="app">
        <h1>Concert Tickets</h1>
        <p>Connecting to {RPC_URL}…</p>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="header">
        <div>
          <h1>Concert Tickets</h1>
          <p className="muted">
            Contract <code>{chain.deployment.address}</code> · network {chain.deployment.network} (chain{" "}
            {chain.deployment.chainId}) · block {blockNumber ?? "…"} · RPC {RPC_URL}
          </p>
        </div>
        <UserSwitcher users={chain.users} actor={actor} onChange={setActor} />
      </header>

      <div className="grid">
        <OperationsPanel
          users={chain.users}
          concerts={concerts}
          actor={actor}
          busy={busy}
          onCreateConcert={(artist, name, date) =>
            runOperation(`createConcert("${artist}", "${name}")`, (c) => c.createConcert(artist, name, date), (r) =>
              `Concert #${eventArg(r, "ConcertCreated", "concertId")} created`,
            )
          }
          onIssue={(concertId, to) =>
            runOperation(`issue(concert #${concertId}, to ${nameOf(to)})`, (c) => c.issue(concertId, to), (r) =>
              `Ticket #${eventArg(r, "Issued", "ticketId")} issued to ${nameOf(to)}, status ACTIVE`,
            )
          }
          onTransfer={(ticketId, to) =>
            runOperation(`transfer(ticket #${ticketId}, to ${nameOf(to)})`, (c) => c.transfer(ticketId, to), (r) =>
              `Ticket #${ticketId}: ${nameOf(eventArg(r, "Transferred", "from"))} → ${nameOf(to)}`,
            )
          }
          onRedeem={(ticketId) =>
            runOperation(`redeem(ticket #${ticketId})`, (c) => c.redeem(ticketId), () =>
              `Ticket #${ticketId} is now REDEEMED`,
            )
          }
        />

        <div className="stack">
          <TicketLookup
            contract={chain.contract}
            concerts={concerts}
            tickets={tickets}
            nameOf={nameOf}
            onRead={logRead}
          />
          <TicketsTable tickets={tickets} concerts={concerts} nameOf={nameOf} onRefresh={refresh} />
        </div>
      </div>

      <OperationLog entries={log} onClear={() => setLog([])} />
    </main>
  );
}
