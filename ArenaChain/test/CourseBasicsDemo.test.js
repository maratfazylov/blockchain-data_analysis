const { ethers } = require("hardhat");
const assert = require("node:assert/strict");

describe("CourseBasicsDemo", function () {
  let demo;
  beforeEach(async () => {
    demo = await ethers.deployContract("CourseBasicsDemo");
  });
  it("255 + 1 вызывает Panic(0x11)", async () => {
    await assert.rejects(demo.checkedAdd(255), /0x11|overflow/i);
  });
  it("unchecked возвращает 0", async () => {
    assert.equal(await demo.uncheckedAdd(255), 0n);
    assert.equal(await demo.checkedAdd(254), 255n);
  });
});
