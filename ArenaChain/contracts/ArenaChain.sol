// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract ArenaChain {
    address public immutable owner = msg.sender;
    uint256 public tips;

    enum State { Open, Finished, Cancelled }
    struct Tournament {
        uint256 id;
        string title;
        string game;
        uint256 fee;
        uint256 capacity;
        uint256 pool;
        State state;
        address winner;
        address[] players;
    }
    Tournament[] private tournaments;
    mapping(uint256 => mapping(address => bool)) public registered;
    // Взносы и спонсорская помощь возвращаются одним платежом при отмене.
    mapping(uint256 => mapping(address => uint256)) public contributions;

    event Created(uint256 indexed id, string title, uint256 fee, uint256 capacity);
    event Joined(uint256 indexed id, address indexed player, uint256 amount);
    event Sponsored(uint256 indexed id, address indexed sponsor, uint256 amount);
    event Awarded(uint256 indexed id, address indexed winner, uint256 amount);
    event Cancelled(uint256 indexed id);
    event Refunded(uint256 indexed id, address indexed recipient, uint256 amount);
    event PaymentReceived(address indexed sender, uint256 amount);
    event Withdrawn(address indexed recipient, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    modifier open(uint256 id) {
        require(id < tournaments.length, "Unknown tournament");
        require(tournaments[id].state == State.Open, "Closed");
        _;
    }

    function createTournament(string calldata title, string calldata game, uint256 fee, uint256 capacity)
        external onlyOwner returns (uint256)
    {
        require(bytes(title).length > 0 && bytes(game).length > 0, "Empty field");
        require(fee > 0, "Zero price");
        require(capacity >= 2 && capacity <= 64, "Bad capacity");
        uint256 id = tournaments.length;
        Tournament storage t = tournaments.push();
        t.id = id;
        t.title = title;
        t.game = game;
        t.fee = fee;
        t.capacity = capacity;
        emit Created(id, title, fee, capacity);
        return id;
    }

    function join(uint256 id) external payable open(id) {
        Tournament storage t = tournaments[id];
        require(!registered[id][msg.sender], "Already joined");
        require(t.players.length < t.capacity, "Full");
        require(msg.value == t.fee, "Wrong amount");
        registered[id][msg.sender] = true;
        t.players.push(msg.sender);
        contributions[id][msg.sender] += msg.value;
        t.pool += msg.value;
        emit Joined(id, msg.sender, msg.value);
    }

    function sponsor(uint256 id) external payable open(id) {
        require(msg.value > 0, "Zero amount");
        contributions[id][msg.sender] += msg.value;
        tournaments[id].pool += msg.value;
        emit Sponsored(id, msg.sender, msg.value);
    }

    function award(uint256 id, address winner) external onlyOwner open(id) {
        Tournament storage t = tournaments[id];
        require(t.players.length >= 2, "Need two players");
        require(registered[id][winner], "Not a player");
        uint256 amount = t.pool;
        t.state = State.Finished;
        t.winner = winner;
        t.pool = 0;
        sendFunds(winner, amount);
        emit Awarded(id, winner, amount);
    }

    function cancel(uint256 id) external onlyOwner open(id) {
        tournaments[id].state = State.Cancelled;
        emit Cancelled(id);
    }

    function refund(uint256 id) external {
        require(id < tournaments.length, "Unknown tournament");
        Tournament storage t = tournaments[id];
        require(t.state == State.Cancelled, "Not cancelled");
        uint256 amount = contributions[id][msg.sender];
        require(amount > 0, "No refund");
        contributions[id][msg.sender] = 0;
        t.pool -= amount;
        sendFunds(msg.sender, amount);
        emit Refunded(id, msg.sender, amount);
    }

    receive() external payable {
        tips += msg.value;
        emit PaymentReceived(msg.sender, msg.value);
    }

    // Владелец может вывести только отдельные переводы организатору.
    function withdraw() external onlyOwner {
        uint256 amount = tips;
        require(amount > 0, "Empty balance");
        tips = 0;
        sendFunds(owner, amount);
        emit Withdrawn(owner, amount);
    }

    function sendFunds(address recipient, uint256 amount) private {
        (bool ok,) = payable(recipient).call{value: amount}("");
        require(ok, "Transfer failed");
    }

    function getAllTournaments() external view returns (Tournament[] memory) { return tournaments; }
    function getContractBalance() external view returns (uint256) { return address(this).balance; }
}
