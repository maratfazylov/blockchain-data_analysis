const { ethers, artifacts, network } = require("hardhat");
const fs = require("node:fs");
const path = require("node:path");
const name = "ArenaChain";

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (![31337n, 11155111n].includes(chainId)) throw Error("Допустимы только Hardhat и Sepolia");
  const contract = await ethers.deployContract(name);
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const tx = await contract.deploymentTransaction().wait();
  const { abi } = await artifacts.readArtifact(name);
  const dir = path.join(__dirname, "../frontend");
  const lib = path.resolve(path.dirname(require.resolve("ethers")), "..");
  fs.copyFileSync(path.join(lib, "dist/ethers.umd.min.js"), path.join(dir, "ethers.min.js"));
  fs.copyFileSync(path.join(lib, "LICENSE.md"), path.join(dir, "ethers-LICENSE.txt"));
  const data = {
    name,
    address,
    chainId: Number(chainId),
    network: network.name,
    abi,
    fromBlock: tx.blockNumber,
    codeHash: ethers.keccak256(await ethers.provider.getCode(address)),
  };
  fs.writeFileSync(path.join(dir, "deployment.json"), JSON.stringify(data, null, 2));
  console.log(
    "Владелец:",
    await contract.owner(),
    "\nКонтракт:",
    address,
    "\nСеть:",
    network.name,
    "\nChain ID:",
    String(chainId),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
