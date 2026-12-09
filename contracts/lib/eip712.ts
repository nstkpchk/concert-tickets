// EIP-712 definitions shared by the contract tests and the demo scripts.
// The client keeps its own copy in client/src/lib/sign.ts - both must stay in sync
// with ConcertTickets.TRANSFER_TYPEHASH / REDEEM_TYPEHASH.
import { TypedDataEncoder, type Signer, type TypedDataField } from "ethers";

export const EIP712_NAME = "ConcertTickets";
export const EIP712_VERSION = "1";

export interface Eip712Domain {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: string;
}

export const TRANSFER_TYPES: Record<string, TypedDataField[]> = {
  Transfer: [
    { name: "ticketId", type: "uint256" },
    { name: "to", type: "address" },
    { name: "nonce", type: "uint256" },
  ],
};

export const REDEEM_TYPES: Record<string, TypedDataField[]> = {
  Redeem: [
    { name: "ticketId", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
};

export function domainFor(chainId: number | bigint, verifyingContract: string): Eip712Domain {
  return { name: EIP712_NAME, version: EIP712_VERSION, chainId: Number(chainId), verifyingContract };
}

export function transferMessage(ticketId: bigint, to: string, nonce: bigint) {
  return { ticketId, to, nonce };
}

export function redeemMessage(ticketId: bigint, nonce: bigint) {
  return { ticketId, nonce };
}

/** Hash the owner's wallet signs - the same value the contract computes in transferDigest(). */
export function transferDigest(domain: Eip712Domain, ticketId: bigint, to: string, nonce: bigint): string {
  return TypedDataEncoder.hash(domain, TRANSFER_TYPES, transferMessage(ticketId, to, nonce));
}

export function redeemDigest(domain: Eip712Domain, ticketId: bigint, nonce: bigint): string {
  return TypedDataEncoder.hash(domain, REDEEM_TYPES, redeemMessage(ticketId, nonce));
}

export function signTransfer(
  signer: Signer,
  domain: Eip712Domain,
  ticketId: bigint,
  to: string,
  nonce: bigint,
): Promise<string> {
  return signer.signTypedData(domain, TRANSFER_TYPES, transferMessage(ticketId, to, nonce));
}

export function signRedeem(
  signer: Signer,
  domain: Eip712Domain,
  ticketId: bigint,
  nonce: bigint,
): Promise<string> {
  return signer.signTypedData(domain, REDEEM_TYPES, redeemMessage(ticketId, nonce));
}
