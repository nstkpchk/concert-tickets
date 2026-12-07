// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ConcertTickets - concert tickets as digital assets (issue / transfer / redeem)
/// @notice Base version (R1-R6): authorization via msg.sender.
///         Person 2 replaces it with EIP-712 signatures + nonce (R7-R8).
contract ConcertTickets {
    enum Status { NONE, ACTIVE, REDEEMED }

    struct Concert {
        string artist;
        string name;
        uint64 date; // unix timestamp
    }

    struct Ticket {
        uint256 concertId;
        address owner;
        Status status;
    }

    address public immutable organizer;
    uint256 public concertCount;
    uint256 public ticketCount;

    mapping(uint256 => Concert) private _concerts;
    mapping(uint256 => Ticket) private _tickets;

    event ConcertCreated(uint256 indexed concertId, string artist, string name, uint64 date);
    event Issued(uint256 indexed ticketId, uint256 indexed concertId, address indexed to);
    event Transferred(uint256 indexed ticketId, address indexed from, address indexed to);
    event Redeemed(uint256 indexed ticketId, address indexed owner);

    error NotOrganizer(address caller);
    error NotOwner(uint256 ticketId, address caller);
    error ZeroAddress();
    error ConcertNotFound(uint256 concertId);
    error TicketNotFound(uint256 ticketId);
    error AlreadyRedeemed(uint256 ticketId);

    modifier onlyOrganizer() {
        if (msg.sender != organizer) revert NotOrganizer(msg.sender);
        _;
    }

    constructor() {
        organizer = msg.sender;
    }

    // ---------- write ----------

    function createConcert(string calldata artist, string calldata name, uint64 date)
        external
        onlyOrganizer
        returns (uint256 concertId)
    {
        concertId = ++concertCount;
        _concerts[concertId] = Concert(artist, name, date);
        emit ConcertCreated(concertId, artist, name, date);
    }

    /// R1: new ticket with a unique id, assigned to `to`, status ACTIVE
    function issue(uint256 concertId, address to) external onlyOrganizer returns (uint256 ticketId) {
        if (concertId == 0 || concertId > concertCount) revert ConcertNotFound(concertId);
        if (to == address(0)) revert ZeroAddress();

        ticketId = ++ticketCount;
        _tickets[ticketId] = Ticket(concertId, to, Status.ACTIVE);
        emit Issued(ticketId, concertId, to);
    }

    /// R3, R4, R6: only the current owner can transfer an ACTIVE ticket
    function transfer(uint256 ticketId, address to) external {
        Ticket storage t = _activeTicket(ticketId);
        if (msg.sender != t.owner) revert NotOwner(ticketId, msg.sender);
        if (to == address(0)) revert ZeroAddress();

        address from = t.owner;
        t.owner = to;
        emit Transferred(ticketId, from, to);
    }

    /// R5, R6: the owner uses the ticket; ownership is preserved
    function redeem(uint256 ticketId) external {
        Ticket storage t = _activeTicket(ticketId);
        if (msg.sender != t.owner) revert NotOwner(ticketId, msg.sender);

        t.status = Status.REDEEMED;
        emit Redeemed(ticketId, t.owner);
    }

    // ---------- read ----------

    /// R2: unambiguous owner lookup
    function ownerOf(uint256 ticketId) external view returns (address) {
        return _existingTicket(ticketId).owner;
    }

    function getTicket(uint256 ticketId) external view returns (Ticket memory) {
        return _existingTicket(ticketId);
    }

    function getConcert(uint256 concertId) external view returns (Concert memory) {
        if (concertId == 0 || concertId > concertCount) revert ConcertNotFound(concertId);
        return _concerts[concertId];
    }

    // ---------- internal ----------

    function _existingTicket(uint256 ticketId) private view returns (Ticket storage t) {
        t = _tickets[ticketId];
        if (t.status == Status.NONE) revert TicketNotFound(ticketId);
    }

    /// Check order: exists -> not REDEEMED (so T6 returns AlreadyRedeemed, not NotOwner)
    function _activeTicket(uint256 ticketId) private view returns (Ticket storage t) {
        t = _existingTicket(ticketId);
        if (t.status == Status.REDEEMED) revert AlreadyRedeemed(ticketId);
    }
}   