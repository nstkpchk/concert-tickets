import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { signRedeem, signTransfer } from "./helpers/eip712";

const ACTIVE = 1n;
const REDEEMED = 2n;

async function deployFixture() {
  // since R7 the owner only signs; `relayer` is an unrelated account that sends the transaction
  const [organizer, alice, bob, charlie, relayer] = await ethers.getSigners();
  const c = await ethers.deployContract("ConcertTickets");
  await c.createConcert("Dawid Podsiadlo", "Tour 2027", 1781222400n);
  return { c, organizer, alice, bob, charlie, relayer };
}

/** A1 issued to Alice */
async function issuedToAliceFixture() {
  const f = await deployFixture();
  await f.c.issue(1n, f.alice.address);
  return { ...f, id: 1n };
}

/** A1: Alice -> Bob, signed by Alice at nonce 0 */
async function transferredToBobFixture() {
  const f = await issuedToAliceFixture();
  const sig = await signTransfer(f.c, f.alice, f.id, f.bob.address, 0n);
  await f.c.connect(f.relayer).transfer(f.id, f.bob.address, 0n, sig);
  return f;
}

/** A1: Alice -> Bob, redeemed by Bob (signed at nonce 1) */
async function redeemedByBobFixture() {
  const f = await transferredToBobFixture();
  const sig = await signRedeem(f.c, f.bob, f.id, 1n);
  await f.c.connect(f.relayer).redeem(f.id, 1n, sig);
  return f;
}

describe("ConcertTickets", () => {
  describe("concerts", () => {
    it("organizer creates a concert", async () => {
      const { c } = await loadFixture(deployFixture);
      const concert = await c.getConcert(1n);
      expect(concert.artist).to.equal("Dawid Podsiadlo");
      expect(concert.name).to.equal("Tour 2027");
      expect(await c.concertCount()).to.equal(1n);
    });

    it("rejects createConcert from a non-organizer", async () => {
      const { c, alice } = await loadFixture(deployFixture);
      await expect(c.connect(alice).createConcert("X", "Y", 0n))
        .to.be.revertedWithCustomError(c, "NotOrganizer")
        .withArgs(alice.address);
    });
  });

  describe("T1 / R1 - issue", () => {
    it("issues A1 to Alice with status ACTIVE", async () => {
      const { c, alice } = await loadFixture(deployFixture);
      await expect(c.issue(1n, alice.address))
        .to.emit(c, "Issued")
        .withArgs(1n, 1n, alice.address);

      const t = await c.getTicket(1n);
      expect(t.owner).to.equal(alice.address);
      expect(t.status).to.equal(ACTIVE);
      expect(t.concertId).to.equal(1n);
      expect(t.nonce).to.equal(0n);
    });

    it("consecutive tickets get unique ids", async () => {
      const { c, alice, bob } = await loadFixture(deployFixture);
      await c.issue(1n, alice.address);
      await c.issue(1n, bob.address);
      expect(await c.ownerOf(1n)).to.equal(alice.address);
      expect(await c.ownerOf(2n)).to.equal(bob.address);
      expect(await c.ticketCount()).to.equal(2n);
    });

    it("rejects issue from a non-organizer", async () => {
      const { c, alice } = await loadFixture(deployFixture);
      await expect(c.connect(alice).issue(1n, alice.address))
        .to.be.revertedWithCustomError(c, "NotOrganizer");
    });

    it("rejects issue for an unknown concert and for the zero address", async () => {
      const { c, alice } = await loadFixture(deployFixture);
      await expect(c.issue(99n, alice.address)).to.be.revertedWithCustomError(c, "ConcertNotFound");
      await expect(c.issue(1n, ethers.ZeroAddress)).to.be.revertedWithCustomError(c, "ZeroAddress");
    });
  });

  describe("T2 / R2 - owner lookup", () => {
    it("ownerOf returns Alice", async () => {
      const { c, alice, id } = await loadFixture(issuedToAliceFixture);
      expect(await c.ownerOf(id)).to.equal(alice.address);
    });

    it("unknown ticket -> TicketNotFound", async () => {
      const { c } = await loadFixture(deployFixture);
      await expect(c.ownerOf(42n)).to.be.revertedWithCustomError(c, "TicketNotFound");
      await expect(c.getTicket(42n)).to.be.revertedWithCustomError(c, "TicketNotFound");
    });
  });

  describe("T3 / R3 - transfer authorized by the owner", () => {
    it("Alice signs A1 -> Bob, the relayer sends it", async () => {
      const { c, alice, bob, relayer, id } = await loadFixture(issuedToAliceFixture);
      const sig = await signTransfer(c, alice, id, bob.address, 0n);

      await expect(c.connect(relayer).transfer(id, bob.address, 0n, sig))
        .to.emit(c, "Transferred")
        .withArgs(id, alice.address, bob.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
      expect(t.nonce).to.equal(1n);
    });

    it("rejects transfer to the zero address", async () => {
      const { c, alice, relayer, id } = await loadFixture(issuedToAliceFixture);
      const sig = await signTransfer(c, alice, id, ethers.ZeroAddress, 0n);
      await expect(c.connect(relayer).transfer(id, ethers.ZeroAddress, 0n, sig))
        .to.be.revertedWithCustomError(c, "ZeroAddress");
    });
  });

  describe("T4 / R4 - transfer without the owner's authorization", () => {
    it("Charlie cannot transfer A1 to himself", async () => {
      const { c, bob, charlie, id } = await loadFixture(transferredToBobFixture);
      const sig = await signTransfer(c, charlie, id, charlie.address, 1n);

      await expect(c.connect(charlie).transfer(id, charlie.address, 1n, sig))
        .to.be.revertedWithCustomError(c, "InvalidSignature")
        .withArgs(id, charlie.address, bob.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
    });

    it("the previous owner (Alice) cannot authorize it anymore", async () => {
      const { c, alice, bob, relayer, id } = await loadFixture(transferredToBobFixture);
      const sig = await signTransfer(c, alice, id, alice.address, 1n);
      await expect(c.connect(relayer).transfer(id, alice.address, 1n, sig))
        .to.be.revertedWithCustomError(c, "InvalidSignature");
      expect(await c.ownerOf(id)).to.equal(bob.address);
    });

    it("the organizer cannot transfer someone else's ticket", async () => {
      const { c, organizer, bob, id } = await loadFixture(transferredToBobFixture);
      const sig = await signTransfer(c, organizer, id, organizer.address, 1n);
      await expect(c.connect(organizer).transfer(id, organizer.address, 1n, sig))
        .to.be.revertedWithCustomError(c, "InvalidSignature");
      expect(await c.ownerOf(id)).to.equal(bob.address);
    });
  });

  describe("T5 / R5 - redeem", () => {
    it("Bob redeems A1, ownership is preserved", async () => {
      const { c, bob, relayer, id } = await loadFixture(transferredToBobFixture);
      const sig = await signRedeem(c, bob, id, 1n);

      await expect(c.connect(relayer).redeem(id, 1n, sig))
        .to.emit(c, "Redeemed")
        .withArgs(id, bob.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(REDEEMED);
    });

    it("a non-owner cannot redeem", async () => {
      const { c, bob, charlie, relayer, id } = await loadFixture(transferredToBobFixture);
      const sig = await signRedeem(c, charlie, id, 1n);
      await expect(c.connect(relayer).redeem(id, 1n, sig)).to.be.revertedWithCustomError(c, "InvalidSignature");
      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
    });
  });

  describe("T6 / R6 - operations on a REDEEMED ticket", () => {
    it("rejects a second redeem", async () => {
      const { c, bob, relayer, id } = await loadFixture(redeemedByBobFixture);
      const sig = await signRedeem(c, bob, id, 2n);

      await expect(c.connect(relayer).redeem(id, 2n, sig))
        .to.be.revertedWithCustomError(c, "AlreadyRedeemed")
        .withArgs(id);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(REDEEMED);
    });

    it("rejects a transfer to Charlie", async () => {
      const { c, bob, charlie, relayer, id } = await loadFixture(redeemedByBobFixture);
      const sig = await signTransfer(c, bob, id, charlie.address, 2n);

      await expect(c.connect(relayer).transfer(id, charlie.address, 2n, sig))
        .to.be.revertedWithCustomError(c, "AlreadyRedeemed")
        .withArgs(id);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(REDEEMED);
    });
  });
});