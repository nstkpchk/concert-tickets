// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ConcertTickets - concert tickets as digital assets (issue / transfer / redeem)
/// @notice R1-R6: ticket model and the three operations.
///         R7: `transfer` and `redeem` are authorized by an EIP-712 signature of the current
///         owner instead of `msg.sender`, so anybody may submit the transaction.
///         R8: each ticket has a `nonce` that is part of the signed message, so one signature
///         authorizes exactly one operation and cannot be replayed.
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
        uint256 nonce; // R8: nonce the next authorization has to be signed with
    }

    address public immutable organizer;
    uint256 public concertCount;
    uint256 public ticketCount;

    mapping(uint256 => Concert) private _concerts;
    mapping(uint256 => Ticket) private _tickets;

    // ---------- EIP-712 ----------

    bytes32 private constant _DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant _TRANSFER_TYPEHASH =
        keccak256("Transfer(uint256 ticketId,address to,uint256 nonce)");
    bytes32 private constant _REDEEM_TYPEHASH = keccak256("Redeem(uint256 ticketId,uint256 nonce)");

    bytes32 public immutable domainSeparator;

    // ---------- events ----------

    event ConcertCreated(uint256 indexed concertId, string artist, string name, uint64 date);
    event Issued(uint256 indexed ticketId, uint256 indexed concertId, address indexed to);
    event Transferred(uint256 indexed ticketId, address indexed from, address indexed to);
    event Redeemed(uint256 indexed ticketId, address indexed owner);

    // ---------- errors ----------

    error NotOrganizer(address caller);
    error ZeroAddress();
    error ConcertNotFound(uint256 concertId);
    error TicketNotFound(uint256 ticketId);
    error AlreadyRedeemed(uint256 ticketId);
    /// R7: no signature, a malformed one, or one made by somebody who is not the owner
    error InvalidSignature(uint256 ticketId, address recovered, address owner);
    /// R8: the authorization was signed for a different nonce - replayed or outdated
    error InvalidNonce(uint256 ticketId, uint256 expected, uint256 provided);

    modifier onlyOrganizer() {
        if (msg.sender != organizer) revert NotOrganizer(msg.sender);
        _;
    }

    constructor() {
        organizer = msg.sender;
        domainSeparator = keccak256(
            abi.encode(
                _DOMAIN_TYPEHASH,
                keccak256("ConcertTickets"),
                keccak256("1"),
                block.chainid,
                address(this)
            )
        );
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

    /// R1: new ticket with a unique id, assigned to `to`, status ACTIVE, nonce 0
    function issue(uint256 concertId, address to) external onlyOrganizer returns (uint256 ticketId) {
        if (concertId == 0 || concertId > concertCount) revert ConcertNotFound(concertId);
        if (to == address(0)) revert ZeroAddress();

        ticketId = ++ticketCount;
        _tickets[ticketId] = Ticket(concertId, to, Status.ACTIVE, 0);
        emit Issued(ticketId, concertId, to);
    }

    /// R3, R4, R6, R7, R8: moves the ticket only if `signature` is the owner's EIP-712 signature
    /// over Transfer(ticketId, to, nonce) and `nonce` is the ticket's current nonce.
    function transfer(uint256 ticketId, address to, uint256 nonce, bytes calldata signature) external {
        Ticket storage t = _activeTicket(ticketId);
        if (to == address(0)) revert ZeroAddress();
        if (nonce != t.nonce) revert InvalidNonce(ticketId, t.nonce, nonce);

        bytes32 digest = _hashTypedData(keccak256(abi.encode(_TRANSFER_TYPEHASH, ticketId, to, nonce)));
        address recovered = _recover(digest, signature);
        if (recovered != t.owner) revert InvalidSignature(ticketId, recovered, t.owner);

        address from = t.owner;
        t.owner = to;
        t.nonce = nonce + 1;
        emit Transferred(ticketId, from, to);
    }

    /// R5, R6, R7, R8: the owner uses the ticket; ownership is preserved
    function redeem(uint256 ticketId, uint256 nonce, bytes calldata signature) external {
        Ticket storage t = _activeTicket(ticketId);
        if (nonce != t.nonce) revert InvalidNonce(ticketId, t.nonce, nonce);

        bytes32 digest = _hashTypedData(keccak256(abi.encode(_REDEEM_TYPEHASH, ticketId, nonce)));
        address recovered = _recover(digest, signature);
        if (recovered != t.owner) revert InvalidSignature(ticketId, recovered, t.owner);

        t.status = Status.REDEEMED;
        t.nonce = nonce + 1;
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

    function _hashTypedData(bytes32 structHash) private view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
    }

    /// Address that signed `digest`, or the zero address when the signature cannot be used -
    /// so a missing or malformed signature is reported as InvalidSignature like any other.
    function _recover(bytes32 digest, bytes calldata signature) private pure returns (address) {
        if (signature.length != 65) return address(0);

        bytes32 r = bytes32(signature[0:32]);
        bytes32 s = bytes32(signature[32:64]);
        uint8 v = uint8(signature[64]);
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);

        return ecrecover(digest, v, r, s);
    }

    function _existingTicket(uint256 ticketId) private view returns (Ticket storage t) {
        t = _tickets[ticketId];
        if (t.status == Status.NONE) revert TicketNotFound(ticketId);
    }

    /// Check order: exists -> not REDEEMED -> nonce -> signature.
    /// So T6 returns AlreadyRedeemed and a replay (T8) returns InvalidNonce.
    function _activeTicket(uint256 ticketId) private view returns (Ticket storage t) {
        t = _existingTicket(ticketId);
        if (t.status == Status.REDEEMED) revert AlreadyRedeemed(ticketId);
    }
}
