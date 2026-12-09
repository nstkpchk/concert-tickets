// EIP-712 helpers for the tests (R7, R8): the owner signs off-chain, anybody may send the tx.
import { ethers } from "hardhat";
import type { Signer } from "ethers";

export const TRANSFER_TYPES = {
  Transfer: [
    { name: "ticketId", type: "uint256" },
    { name: "to", type: "address" },
    { name: "nonce", type: "uint256" },
  ],
};

export const REDEEM_TYPES = {
  Redeem: [
    { name: "ticketId", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
};

async function domainOf(c: { getAddress(): Promise<string> }) {
  const { chainId } = await ethers.provider.getNetwork();
  return { name: "ConcertTickets", version: "1", chainId, verifyingContract: await c.getAddress() };
}

export async function signTransfer(
  c: { getAddress(): Promise<string> },
  signer: Signer,
  ticketId: bigint,
  to: string,
  nonce: bigint,
): Promise<string> {
  return signer.signTypedData(await domainOf(c), TRANSFER_TYPES, { ticketId, to, nonce });
}

export async function signRedeem(
  c: { getAddress(): Promise<string> },
  signer: Signer,
  ticketId: bigint,
  nonce: bigint,
): Promise<string> {
  return signer.signTypedData(await domainOf(c), REDEEM_TYPES, { ticketId, nonce });
}
