// R7 / R8: EIP-712 authorizations for transfer and redeem.
//
// The owner signs the operation off-chain; the transaction may be sent by anybody. The signature
// covers the ticket, the recipient and the ticket's current nonce, so it authorizes exactly one
// operation and cannot be replayed (R8).
import type { Signer, TypedDataDomain } from "ethers";

const TRANSFER_TYPES = {
  Transfer: [
    { name: "ticketId", type: "uint256" },
    { name: "to", type: "address" },
    { name: "nonce", type: "uint256" },
  ],
};

const REDEEM_TYPES = {
  Redeem: [
    { name: "ticketId", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
};

export type OperationKind = "Transfer" | "Redeem";

/** The empty signature used to show that an unauthorized operation is rejected (T7). */
export const NO_SIGNATURE = "0x";

/** Everything needed to send an operation again, byte for byte, without signing anew (T8). */
export interface Authorization {
  id: number;
  kind: OperationKind;
  ticketId: bigint;
  /** recipient - only for Transfer */
  to: string | null;
  nonce: bigint;
  signerName: string;
  signature: string;
}

export function domainFor(chainId: number, verifyingContract: string): TypedDataDomain {
  return { name: "ConcertTickets", version: "1", chainId, verifyingContract };
}

export async function signOperation(
  signer: Signer,
  domain: TypedDataDomain,
  kind: OperationKind,
  ticketId: bigint,
  to: string | null,
  nonce: bigint,
): Promise<string> {
  return kind === "Transfer"
    ? signer.signTypedData(domain, TRANSFER_TYPES, { ticketId, to, nonce })
    : signer.signTypedData(domain, REDEEM_TYPES, { ticketId, nonce });
}

export function describeAuthorization(a: Authorization): string {
  return a.kind === "Transfer"
    ? `Transfer(ticketId=${a.ticketId}, to=${a.to}, nonce=${a.nonce})`
    : `Redeem(ticketId=${a.ticketId}, nonce=${a.nonce})`;
}
