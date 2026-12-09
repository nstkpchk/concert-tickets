// T7 / R7 - the right to move a ticket comes from the owner's key, not from msg.sender.
// T8 / R8 - the same operation with the same authorization is accepted only once.
import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { signRedeem, signTransfer } from "./helpers/eip712";

const ACTIVE = 1n;

/** A2 issued to Alice; `relayer` sends every transaction and pays the gas. */
async function a2ToAliceFixture() {
  const [organizer, alice, bob, charlie, relayer] = await ethers.getSigners();
  const c = await ethers.deployContract("ConcertTickets");
  await c.createConcert("Dawid Podsiadlo", "Tour 2027", 1781222400n);
  await c.issue(1n, alice.address);
  return { c, organizer, alice, bob, charlie, relayer, id: 1n };
}

describe("Authorization (R7, R8)", () => {
  describe("T7 / R7 - cryptographic authorization", () => {
    it("rejects a transfer sent without a signature", async () => {
      const { c, alice, bob, relayer, id } = await loadFixture(a2ToAliceFixture);

      await expect(c.connect(relayer).transfer(id, bob.address, 0n, "0x"))
        .to.be.revertedWithCustomError(c, "InvalidSignature")
        .withArgs(id, ethers.ZeroAddress, alice.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(alice.address);
      expect(t.status).to.equal(ACTIVE);
      expect(t.nonce).to.equal(0n);
    });

    it("rejects a transfer signed by another user (Charlie)", async () => {
      const { c, alice, bob, charlie, relayer, id } = await loadFixture(a2ToAliceFixture);
      const sig = await signTransfer(c, charlie, id, bob.address, 0n);

      await expect(c.connect(relayer).transfer(id, bob.address, 0n, sig))
        .to.be.revertedWithCustomError(c, "InvalidSignature")
        .withArgs(id, charlie.address, alice.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(alice.address);
      expect(t.status).to.equal(ACTIVE);
      expect(t.nonce).to.equal(0n);
    });

    it("accepts the transfer signed by Alice, whoever sends the transaction", async () => {
      const { c, alice, bob, charlie, id } = await loadFixture(a2ToAliceFixture);
      const sig = await signTransfer(c, alice, id, bob.address, 0n);

      // Charlie pays the gas for an operation he cannot authorize himself
      await expect(c.connect(charlie).transfer(id, bob.address, 0n, sig))
        .to.emit(c, "Transferred")
        .withArgs(id, alice.address, bob.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
      expect(t.nonce).to.equal(1n);
    });

    it("the owner's key does not have to be known to the node and needs no gas", async () => {
      const { c, bob, relayer } = await loadFixture(a2ToAliceFixture);
      const holder = ethers.Wallet.createRandom(); // a key that exists only in this test
      await c.issue(1n, holder.address);
      const id = await c.ticketCount();
      expect(await ethers.provider.getBalance(holder.address)).to.equal(0n);

      const sig = await signTransfer(c, holder, id, bob.address, 0n);
      await expect(c.connect(relayer).transfer(id, bob.address, 0n, sig))
        .to.emit(c, "Transferred")
        .withArgs(id, holder.address, bob.address);
    });

    it("redeem needs the owner's signature too", async () => {
      const { c, alice, charlie, relayer, id } = await loadFixture(a2ToAliceFixture);

      await expect(c.connect(relayer).redeem(id, 0n, "0x")).to.be.revertedWithCustomError(c, "InvalidSignature");
      await expect(
        c.connect(relayer).redeem(id, 0n, await signRedeem(c, charlie, id, 0n)),
      ).to.be.revertedWithCustomError(c, "InvalidSignature");

      await expect(c.connect(relayer).redeem(id, 0n, await signRedeem(c, alice, id, 0n)))
        .to.emit(c, "Redeemed")
        .withArgs(id, alice.address);
    });
  });

  describe("T8 / R8 - an authorization can be used only once", () => {
    it("rejects the very same operation and signature sent again", async () => {
      const { c, alice, bob, relayer, id } = await loadFixture(a2ToAliceFixture);
      const sig = await signTransfer(c, alice, id, bob.address, 0n);

      await c.connect(relayer).transfer(id, bob.address, 0n, sig);

      // byte for byte the same call as the successful one, no new signature
      await expect(c.connect(relayer).transfer(id, bob.address, 0n, sig))
        .to.be.revertedWithCustomError(c, "InvalidNonce")
        .withArgs(id, 1n, 0n);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
      expect(t.nonce).to.equal(1n);
    });

    it("two authorizations signed for the same nonce: only one becomes part of the state", async () => {
      const { c, alice, bob, charlie, relayer, id } = await loadFixture(a2ToAliceFixture);
      // both prepared before either is sent; each is correct on its own
      const toBob = await signTransfer(c, alice, id, bob.address, 0n);
      const toCharlie = await signTransfer(c, alice, id, charlie.address, 0n);

      await c.connect(relayer).transfer(id, bob.address, 0n, toBob);
      await expect(c.connect(relayer).transfer(id, charlie.address, 0n, toCharlie))
        .to.be.revertedWithCustomError(c, "InvalidNonce")
        .withArgs(id, 1n, 0n);

      expect(await c.ownerOf(id)).to.equal(bob.address);
    });
  });
});
