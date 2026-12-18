// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract CourseBasicsDemo {
    uint8 public limit = 255;
    bool internal enabled = true;
    address private creator = msg.sender;

    function checkedAdd(uint8 value) external pure returns (uint8) {
        return value + 1;
    }

    function uncheckedAdd(uint8 value) external pure returns (uint8) {
        unchecked { return value + 1; }
    }
}
