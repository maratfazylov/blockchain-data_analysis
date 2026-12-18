// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Локальная модель рынка. Запись в реестре не связана с игровым аккаунтом.
contract EmberMarket {
    struct Item {
        address owner;
        uint256 price; // В wei. Ноль означает, что предмет снят с продажи.
    }

    mapping(uint256 => Item) public items;
    event Listed(uint256 indexed id, address indexed seller, uint256 price);
    event Cancelled(uint256 indexed id, address indexed seller, uint256 price);
    event Sold(uint256 indexed id, address indexed buyer, address indexed seller, uint256 price);

    constructor(address seller, uint256[] memory prices) {
        require(seller != address(0) && seller != msg.sender, "Invalid seller");
        for (uint256 i = 0; i < prices.length; ++i) {
            uint256 price = prices[i];
            items[i + 1] = Item(price == 0 ? msg.sender : seller, price);
            if (price > 0) emit Listed(i + 1, seller, price);
        }
    }

    modifier onlyOwner(uint256 id) {
        require(items[id].owner == msg.sender, "Not owner");
        _;
    }

    function list(uint256 id, uint256 price) external onlyOwner(id) {
        require(price > 0, "Zero price");
        require(items[id].price == 0, "Already listed");
        items[id].price = price;
        emit Listed(id, msg.sender, price);
    }

    function cancel(uint256 id) external onlyOwner(id) {
        uint256 price = items[id].price;
        require(price > 0, "Not listed");
        items[id].price = 0;
        emit Cancelled(id, msg.sender, price);
    }

    function buy(uint256 id) external payable {
        Item storage item = items[id];
        address seller = item.owner;
        require(item.price > 0, "Not listed");
        require(seller != msg.sender, "Own item");
        require(msg.value == item.price, "Wrong price");

        item.owner = msg.sender;
        item.price = 0;
        (bool ok,) = payable(seller).call{value: msg.value}("");
        require(ok, "Payment failed");
        emit Sold(id, msg.sender, seller, msg.value);
    }
}
