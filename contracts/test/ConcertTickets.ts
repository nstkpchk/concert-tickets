import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const ACTIVE = 1n;
const REDEEMED = 2n;

async function deployFixture() {
  const [organizer, alice, bob, charlie] = await ethers.getSigners();
  const c = await ethers.deployContract("ConcertTickets");
  await c.createConcert("Dawid Podsiadlo", "Tour 2027", 1781222400n);
  return { c, organizer, alice, bob, charlie };
}

/** A1 issued to Alice */
async function issuedToAliceFixture() {
  const f = await deployFixture();
  await f.c.issue(1n, f.alice.address);
  return { ...f, id: 1n };
}

/** A1: Alice -> Bob */
async function transferredToBobFixture() {
  const f = await issuedToAliceFixture();
  await f.c.connect(f.alice).transfer(f.id, f.bob.address);
  return f;
}

/** A1: Alice -> Bob, redeemed by Bob */
async function redeemedByBobFixture() {
  const f = await transferredToBobFixture();
  await f.c.connect(f.bob).redeem(f.id);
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

  describe("T3 / R3 - transfer by owner", () => {
    it("Alice transfers A1 to Bob", async () => {
      const { c, alice, bob, id } = await loadFixture(issuedToAliceFixture);
      await expect(c.connect(alice).transfer(id, bob.address))
        .to.emit(c, "Transferred")
        .withArgs(id, alice.address, bob.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
    });

    it("rejects transfer to the zero address", async () => {
      const { c, alice, id } = await loadFixture(issuedToAliceFixture);
      await expect(c.connect(alice).transfer(id, ethers.ZeroAddress))
        .to.be.revertedWithCustomError(c, "ZeroAddress");
    });
  });

  describe("T4 / R4 - transfer by non-owner", () => {
    it("Charlie cannot transfer A1 to himself", async () => {
      const { c, bob, charlie, id } = await loadFixture(transferredToBobFixture);
      await expect(c.connect(charlie).transfer(id, charlie.address))
        .to.be.revertedWithCustomError(c, "NotOwner")
        .withArgs(id, charlie.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
    });

    it("the previous owner (Alice) cannot transfer it anymore", async () => {
      const { c, alice, bob, id } = await loadFixture(transferredToBobFixture);
      await expect(c.connect(alice).transfer(id, alice.address))
        .to.be.revertedWithCustomError(c, "NotOwner");
      expect(await c.ownerOf(id)).to.equal(bob.address);
    });

    it("the organizer cannot transfer someone else's ticket", async () => {
      const { c, organizer, bob, id } = await loadFixture(transferredToBobFixture);
      await expect(c.connect(organizer).transfer(id, organizer.address))
        .to.be.revertedWithCustomError(c, "NotOwner");
      expect(await c.ownerOf(id)).to.equal(bob.address);
    });
  });

  describe("T5 / R5 - redeem", () => {
    it("Bob redeems A1, ownership is preserved", async () => {
      const { c, bob, id } = await loadFixture(transferredToBobFixture);
      await expect(c.connect(bob).redeem(id))
        .to.emit(c, "Redeemed")
        .withArgs(id, bob.address);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(REDEEMED);
    });

    it("a non-owner cannot redeem", async () => {
      const { c, bob, charlie, id } = await loadFixture(transferredToBobFixture);
      await expect(c.connect(charlie).redeem(id)).to.be.revertedWithCustomError(c, "NotOwner");
      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(ACTIVE);
    });
  });

  describe("T6 / R6 - operations on a REDEEMED ticket", () => {
    it("rejects a second redeem", async () => {
      const { c, bob, id } = await loadFixture(redeemedByBobFixture);
      await expect(c.connect(bob).redeem(id))
        .to.be.revertedWithCustomError(c, "AlreadyRedeemed")
        .withArgs(id);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(REDEEMED);
    });

    it("rejects a transfer to Charlie", async () => {
      const { c, bob, charlie, id } = await loadFixture(redeemedByBobFixture);
      await expect(c.connect(bob).transfer(id, charlie.address))
        .to.be.revertedWithCustomError(c, "AlreadyRedeemed")
        .withArgs(id);

      const t = await c.getTicket(id);
      expect(t.owner).to.equal(bob.address);
      expect(t.status).to.equal(REDEEMED);
    });
  });
});