import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  JsonRpcProvider,
  Transaction,
  ZeroAddress,
  type Contract,
  type ContractTransactionReceipt,
  type ContractTransactionResponse,
} from "ethers";
import {
  connectChain,
  contractInterface,
  readAllConcerts,
  readAllTickets,
  readTicket,
  type AuthorizeAs,
  type Chain,
  type Concert,
  type Identity,
  type Ticket,
  type UserName,
} from "./lib/chain";
import { decodeError, type Outcome } from "./lib/errors";
import { shortAddress } from "./lib/format";
import {
  createKey,
  HOLDER_NAMES,
  listStoredKeys,
  unlockKey,
  wipeKeys,
  type HolderName,
  type StoredKey,
  type Vault,
} from "./lib/keystore";
import {
  describeAuthorization,
  domainFor,
  NO_SIGNATURE,
  signOperation,
  type Authorization,
  type OperationKind,
} from "./lib/signing";
import OperationsPanel from "./components/OperationsPanel";
import KeysPanel, { SignIn } from "./components/KeysPanel";
import AuthorizationsPanel from "./components/AuthorizationsPanel";
import TicketLookup from "./components/TicketLookup";
import TicketsTable from "./components/TicketsTable";
import TicketHistory from "./components/TicketHistory";
import OperationLog, { type LogEntry } from "./components/OperationLog";

// One tab = one user. The main tab is the organizer; "Act as <name>" opens ?user=<name> in a new tab,
// which asks for that user's password and holds only that user's key.
const sessionUser = HOLDER_NAMES.find((n) => n === new URLSearchParams(location.search).get("user")) ?? null;
const actor: UserName = sessionUser ?? "Organizer";
document.title = `Concert Tickets – ${actor}`;

/** Other tabs change the chain too - re-read the state this often. */
const REFRESH_MS = 3_000;

export default function App() {
  const [chain, setChain] = useState<Chain | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [blockNumber, setBlockNumber] = useState<number | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [busy, setBusy] = useState(false);

  // R7: the holders' keys, kept in this browser only; the vault holds at most this tab's user
  const [storedKeys, setStoredKeys] = useState<StoredKey[]>(() => listStoredKeys());
  const [vault, setVault] = useState<Vault>({});
  const [keyError, setKeyError] = useState<string | null>(null);

  // R8: every signature made here, with the exact operation it authorizes
  const [authorizations, setAuthorizations] = useState<Authorization[]>([]);
  const authSeq = useRef(0);
  // R13: the last two conflicting authorizations (same ticket, same nonce), not sent yet
  const [conflictPair, setConflictPair] = useState<Authorization[] | null>(null);
  // T12: "RPC 1 off" - the client treats RPC 1 as down
  const [rpc1Off, setRpc1Off] = useState(false);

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
    const timer = setInterval(() => refresh().catch(() => undefined), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  // A user created in another tab: the browser tells every other tab that localStorage changed.
  useEffect(() => {
    const onStorage = () => setStoredKeys(listStoredKeys());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const identities = useMemo<Identity[]>(() => {
    const holders = HOLDER_NAMES.map((name) => ({
      name: name as UserName,
      address: storedKeys.find((k) => k.name === name)?.address ?? "",
      unlocked: Boolean(vault[name]),
    }));
    if (!chain) return holders;
    // the organizer's key is the relayer's, so it can sign only in the organizer tab
    const organizer = { name: "Organizer" as UserName, address: chain.relayer.address, unlocked: sessionUser === null };
    return [organizer, ...holders];
  }, [chain, storedKeys, vault]);

  /** Shows a known participant's name instead of the raw address. */
  const nameOf = useCallback(
    (address: string) => {
      if (!address || address === ZeroAddress) return "nobody";
      return (
        identities.find((i) => i.address && i.address.toLowerCase() === address.toLowerCase())?.name ??
        shortAddress(address)
      );
    },
    [identities],
  );

  const addLog = useCallback((entry: Omit<LogEntry, "id" | "time">) => {
    setLog((prev) => [{ ...entry, id: prev.length + 1, time: new Date() }, ...prev]);
  }, []);

  /** Reads an event emitted by the transaction, e.g. the new ticket id from `Issued`. */
  const eventArg = (receipt: ContractTransactionReceipt, event: string, arg: string) => {
    for (const l of receipt.logs) {
      const parsed = contractInterface.parseLog(l);
      if (parsed?.name === event) return parsed.args[arg];
    }
    return undefined;
  };

  /**
   * Sends one transaction from the relayer and records SUCCESS / REJECTED / FAILED.
   * The client never blocks an operation itself: every rejection comes from the contract.
   */
  const sendTx = useCallback(
    async (
      as: string,
      action: string,
      send: (c: Contract) => Promise<ContractTransactionResponse>,
      describe?: (receipt: ContractTransactionReceipt) => string,
    ) => {
      try {
        const contract = chain!.contract.connect(chain!.relayer.signer) as Contract;
        const tx = await send(contract);
        const receipt = (await tx.wait())!;
        addLog({
          actor: as,
          action,
          outcome: "SUCCESS",
          detail: describe?.(receipt) ?? "",
          txHash: receipt.hash,
          block: receipt.blockNumber,
          via: `RPC ${chain!.provider.active + 1}`,
        });
      } catch (e) {
        const { outcome, message } = decodeError(e, contractInterface, nameOf);
        addLog({ actor: as, action, outcome, detail: message });
      }
    },
    [chain, addLog, nameOf],
  );

  const withBusy = useCallback(
    (fn: () => Promise<void>) => {
      setBusy(true);
      fn()
        .catch((e: Error) => addLog({ actor, action: "operation", outcome: "FAILED", detail: e.message }))
        .finally(() => {
          setBusy(false);
          refresh().catch(() => undefined);
        });
    },
    [actor, addLog, refresh],
  );

  /** R7: signs one operation with a key held in this browser and remembers it for T8. */
  const authorize = useCallback(
    async (
      kind: OperationKind,
      ticketId: bigint,
      to: string | null,
      nonce: bigint,
      signerName: UserName,
    ): Promise<Authorization> => {
      const signer = signerName === "Organizer" ? chain!.relayer.signer : vault[signerName as HolderName];
      if (!signer) throw new Error(`${signerName} has no unlocked key in this browser.`);

      const domain = domainFor(chain!.deployment.chainId, chain!.deployment.address);
      const signature = await signOperation(signer, domain, kind, ticketId, to, nonce);
      const auth: Authorization = { id: ++authSeq.current, kind, ticketId, to, nonce, signerName, signature };
      setAuthorizations((prev) => [auth, ...prev]);
      return auth;
    },
    [chain, vault],
  );

  /** Current nonce of the ticket; the signature is bound to it (R8). */
  const currentNonce = async (ticketId: bigint) => (await readTicket(chain!.contract, ticketId)).nonce;

  const onCreateConcert = (artist: string, name: string, date: bigint) =>
    withBusy(async () => {
      await sendTx(
        "Organizer",
        `createConcert("${artist}", "${name}")`,
        (c) => c.createConcert(artist, name, date),
        (r) => `Concert #${eventArg(r, "ConcertCreated", "concertId")} created`,
      );
    });

  const onIssue = (concertId: bigint, to: string) =>
    withBusy(async () => {
      await sendTx(
        "Organizer",
        `issue(concert #${concertId}, to ${nameOf(to)})`,
        (c) => c.issue(concertId, to),
        (r) => `Ticket #${eventArg(r, "Issued", "ticketId")} issued to ${nameOf(to)}, status ACTIVE`,
      );
    });

  /** T7: read the nonce, sign with the chosen key (or send no signature at all), then submit. */
  const onTransfer = (ticketId: bigint, to: string, authorizeAs: AuthorizeAs) =>
    withBusy(async () => {
      const as = authorizeAs === "none" ? "(no signature)" : authorizeAs;
      let nonce: bigint;
      try {
        nonce = await currentNonce(ticketId);
      } catch (e) {
        const { outcome, message } = decodeError(e, contractInterface, nameOf);
        addLog({ actor: as, action: `getTicket(#${ticketId})`, outcome, detail: message });
        return;
      }

      const signature =
        authorizeAs === "none" ? NO_SIGNATURE : (await authorize("Transfer", ticketId, to, nonce, authorizeAs)).signature;

      await sendTx(
        as,
        `transfer(#${ticketId}, to ${nameOf(to)}, nonce ${nonce})`,
        (c) => c.transfer(ticketId, to, nonce, signature),
        (r) => `Ticket #${ticketId}: ${nameOf(eventArg(r, "Transferred", "from"))} → ${nameOf(to)}`,
      );
    });

  const onRedeem = (ticketId: bigint, authorizeAs: AuthorizeAs) =>
    withBusy(async () => {
      const as = authorizeAs === "none" ? "(no signature)" : authorizeAs;
      let nonce: bigint;
      try {
        nonce = await currentNonce(ticketId);
      } catch (e) {
        const { outcome, message } = decodeError(e, contractInterface, nameOf);
        addLog({ actor: as, action: `getTicket(#${ticketId})`, outcome, detail: message });
        return;
      }

      const signature =
        authorizeAs === "none" ? NO_SIGNATURE : (await authorize("Redeem", ticketId, null, nonce, authorizeAs)).signature;

      await sendTx(
        as,
        `redeem(#${ticketId}, nonce ${nonce})`,
        (c) => c.redeem(ticketId, nonce, signature),
        () => `Ticket #${ticketId} is now REDEEMED`,
      );
    });

  /** T8: the stored operation and signature are sent again, with nothing signed anew. */
  const onResubmit = (a: Authorization) =>
    withBusy(async () => {
      await sendTx(
        a.signerName,
        `resend #${a.id}: ${describeAuthorization(a)}`,
        (c) =>
          a.kind === "Transfer"
            ? c.transfer(a.ticketId, a.to!, a.nonce, a.signature)
            : c.redeem(a.ticketId, a.nonce, a.signature),
        () => "accepted",
      );
    });

  /** R13 groundwork for Person 4: two authorizations for one nonce, neither of them sent. */
  const onPrepareConflicting = (ticketId: bigint, first: HolderName, second: HolderName) =>
    withBusy(async () => {
      let ticket: Ticket;
      try {
        ticket = await readTicket(chain!.contract, ticketId);
      } catch (e) {
        const { outcome, message } = decodeError(e, contractInterface, nameOf);
        addLog({ actor, action: `getTicket(#${ticketId})`, outcome, detail: message });
        return;
      }

      const action = `sign 2 × Transfer(#${ticketId}, nonce ${ticket.nonce})`;
      const owner = identities.find((i) => i.address && i.address.toLowerCase() === ticket.owner.toLowerCase());
      if (!owner) {
        addLog({ actor, action, outcome: "FAILED", detail: `no key for the owner of ticket #${ticketId}` });
        return;
      }

      try {
        const pair: Authorization[] = [];
        for (const name of [first, second]) {
          const target = identities.find((i) => i.name === name);
          if (!target?.address) throw new Error(`${name} has no address in this browser yet.`);
          pair.push(await authorize("Transfer", ticketId, target.address, ticket.nonce, owner.name));
        }
        setConflictPair(pair);
        addLog({
          actor: owner.name,
          action,
          outcome: "SUCCESS",
          detail: `authorizations for ${first} and ${second} prepared, neither sent`,
        });
      } catch (e) {
        addLog({ actor: owner.name, action, outcome: "FAILED", detail: (e as Error).message });
      }
    });

  /**
   * R13 / T13: both conflicting transfers are signed into transactions first and then sent, the first
   * via RPC 1 and the second via RPC 2. The chain puts them in one order; the contract accepts the first
   * and rejects the second with InvalidNonce. A fixed gas limit skips gas estimation, so the loser is mined too.
   */
  const onRace = () =>
    withBusy(async () => {
      const { provider, relayer, deployment } = chain!;
      const nonce = await provider.getTransactionCount(relayer.address, "pending");
      const fees = await provider.getFeeData();
      const txs = await Promise.all(
        conflictPair!.map(async (a, i) =>
          Transaction.from(
            await relayer.signer.signTransaction({
              type: 2,
              chainId: deployment.chainId,
              to: deployment.address,
              data: contractInterface.encodeFunctionData("transfer", [a.ticketId, a.to, a.nonce, a.signature]),
              nonce: nonce + i,
              gasLimit: 200_000n,
              maxFeePerGas: fees.maxFeePerGas,
              maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
            }),
          ),
        ),
      );
      // straight to RPC 1 and RPC 2, one right after the other - both are in flight before either is confirmed.
      // A local node mines a reverted tx but answers with an error, so the receipt decides, not the answer.
      const accepted: boolean[] = [];
      for (const [i, tx] of txs.entries()) {
        const rpc = new JsonRpcProvider(provider.urls[i], deployment.chainId, { staticNetwork: true });
        accepted.push(await rpc.broadcastTransaction(tx.serialized).then(() => true, () => false));
      }

      for (const [i, tx] of txs.entries()) {
        const a = conflictPair![i];
        const action = `T13: transfer(#${a.ticketId}, to ${nameOf(a.to!)}, nonce ${a.nonce}) via RPC ${i + 1}`;
        const receipt = accepted[i]
          ? await provider.waitForTransaction(tx.hash!, 1, 120_000)
          : await provider.getTransactionReceipt(tx.hash!);
        if (!receipt) {
          addLog({ actor: a.signerName, action, outcome: "FAILED", detail: "not accepted by the RPC" });
        } else if (receipt.status === 1) {
          addLog({ actor: a.signerName, action, outcome: "SUCCESS", detail: "won", txHash: receipt.hash, block: receipt.blockNumber });
        } else {
          // replay the call on the state after that block to get the contract's reason
          const reason = await provider
            .call({ to: tx.to, data: tx.data, from: tx.from, blockTag: receipt.blockNumber })
            .then(() => "reverted", (e) => decodeError(e, contractInterface, nameOf).message);
          addLog({ actor: a.signerName, action, outcome: "REJECTED", detail: `lost – ${reason}`, txHash: receipt.hash, block: receipt.blockNumber });
        }
      }
      setConflictPair(null);
    });

  const runKeyTask = (task: () => Promise<void>) => {
    setKeyError(null);
    setBusy(true);
    task()
      .catch((e: Error) => setKeyError(e.message))
      .finally(() => setBusy(false));
  };

  const logRead = useCallback(
    (action: string, outcome: Outcome, detail: string) => addLog({ actor, action, outcome, detail }),
    [addLog],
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
        <p>Connecting…</p>
      </main>
    );
  }
  if (sessionUser && !vault[sessionUser]) {
    return (
      <main className="app">
        <h1>Concert Tickets</h1>
        <SignIn
          name={sessionUser}
          busy={busy}
          error={keyError}
          onSignIn={(password) =>
            runKeyTask(async () => setVault({ [sessionUser]: await unlockKey(sessionUser, password) }))
          }
        />
      </main>
    );
  }

  const me = identities.find((i) => i.name === actor);

  return (
    <main className="app">
      <header className="header">
        <div>
          <h1>Concert Tickets</h1>
          <p className="muted">
            Contract <code>{chain.deployment.address}</code> · network {chain.deployment.network} (chain{" "}
            {chain.deployment.chainId}) · block {blockNumber ?? "…"} · in use: RPC {chain.provider.active + 1} of{" "}
            {chain.provider.urls.length} ·{" "}
            <label>
              <input
                type="checkbox"
                checked={rpc1Off}
                onChange={(e) => {
                  if (e.target.checked) chain.provider.disabled.add(0);
                  else chain.provider.disabled.delete(0);
                  setRpc1Off(e.target.checked);
                }}
              />{" "}
              RPC 1 off (T12)
            </label>
          </p>
        </div>
        <p>
          Signed in as <strong>{actor}</strong> {me?.address && <code>{shortAddress(me.address)}</code>}
        </p>
      </header>

      <div className="grid">
        <OperationsPanel
          identities={identities}
          concerts={concerts}
          actor={actor}
          busy={busy}
          onCreateConcert={onCreateConcert}
          onIssue={onIssue}
          onTransfer={onTransfer}
          onRedeem={onRedeem}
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

      <KeysPanel
        storedKeys={storedKeys}
        sessionUser={sessionUser}
        busy={busy}
        error={keyError}
        onCreate={(name, password) =>
          runKeyTask(async () => {
            await createKey(name, password);
            setStoredKeys(listStoredKeys());
          })
        }
        onWipe={() => {
          wipeKeys();
          setStoredKeys([]);
        }}
      />

      <AuthorizationsPanel
        authorizations={authorizations}
        busy={busy}
        canRace={conflictPair !== null}
        onResubmit={onResubmit}
        onPrepareConflicting={onPrepareConflicting}
        onRace={onRace}
      />

      <TicketHistory chain={chain} nameOf={nameOf} />

      <OperationLog entries={log} onClear={() => setLog([])} />
    </main>
  );
}
