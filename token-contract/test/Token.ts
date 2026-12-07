import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

describe("Token", async function () {
  const { viem } = await network.connect();

  it("При создании выдаёт монеты", async function () {
    // Развернуть токен
    const totalBalance = 10000n * 10n ** 18n;
    const token = await viem.deployContract("Token", ["HelloToken", "HELLO", totalBalance]);

    // Получить адрес создателя
    const [creator] = await viem.getWalletClients();
    const creatorAddress = creator.account.address;

    // Проверить баланс создателя
    const creatorBalance = await token.read.balanceOf([creatorAddress]);
    assert.equal(creatorBalance, totalBalance);

    // Получить события перевода
    const publicClient = await viem.getPublicClient();
    const deploymentBlock = await publicClient.getBlockNumber();

    const events = await publicClient.getContractEvents({
      address: token.address,
      abi: token.abi,
      eventName: "Transfer",
      fromBlock: deploymentBlock,
      strict: true,
    });

    // Ожидаем только один перевод
    assert.equal(events.length, 1);
    assert.equal(events[0].args.from, "0x0000000000000000000000000000000000000000");
    assert.equal(events[0].args.to?.toLowerCase(), creatorAddress.toLowerCase());
    assert.equal(BigInt(events[0].args.value ?? 0n), totalBalance);
  });

  it("Владелец может чеканить монеты. Не владелец не может", async () => {
    const publicClient = await viem.getPublicClient();
    const [owner, nonOwner] = await viem.getWalletClients();
    const ownerAddress = owner.account.address;
    const nonOwnerAddress = nonOwner.account.address;

    const totalBalance = 10000n * 10n ** 18n;
    const token = await viem.deployContract("Token", ["HelloToken", "HELLO", totalBalance]);
    const mintAmount = 10n * 10n ** 18n;

    // Mint by owner - specify owner wallet in `account` param
    const mintTxHash = await token.write.mint([nonOwnerAddress, mintAmount], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash: mintTxHash });

    const deploymentBlock = await publicClient.getBlockNumber();
    const events = await publicClient.getContractEvents({
      address: token.address,
      abi: token.abi,
      eventName: "Transfer",
      fromBlock: deploymentBlock,
      strict: true,
    });

    assert(events.length > 0, "No Transfer events emitted");
    const transferEvent = events[0];
    assert.equal(transferEvent.args.from, "0x0000000000000000000000000000000000000000");
    assert.equal(transferEvent.args.to?.toLowerCase(), nonOwnerAddress.toLowerCase());
    assert.equal(BigInt(transferEvent.args.value ?? 0n), mintAmount);

    // эмиссия увеличилась ровно на сумму чеканки
    assert.equal(await token.read.totalSupply(), totalBalance + mintAmount);
    assert.equal(await token.read.balanceOf([nonOwnerAddress]), mintAmount);

    // Mint by non-owner must fail - specify nonOwner account here
    try {
      await token.write.mint([nonOwnerAddress, mintAmount], {
        account: nonOwner.account,
      });
      assert.fail("Expected mint call by non-owner to throw");
    } catch (e: any) {
      assert.match(e.message, /Ownable: caller is not the owner/);
    }
  });

  it("Перевод и одобрение работают по стандарту", async function () {
    const totalBalance = 10000n * 10n ** 18n;
    const token = await viem.deployContract("Token", ["HelloToken", "HELLO", totalBalance]);
    const [creator, spender] = await viem.getWalletClients();
    const creatorAddress = creator.account.address;
    const spenderAddress = spender.account.address;

    // transfer уменьшает баланс отправителя и увеличивает баланс получателя
    const amount = 250n * 10n ** 18n;
    await token.write.transfer([spenderAddress, amount], { account: creator.account });
    assert.equal(await token.read.balanceOf([creatorAddress]), totalBalance - amount);
    assert.equal(await token.read.balanceOf([spenderAddress]), amount);

    // approve + transferFrom списывают разрешённую сумму из allowance
    const allowed = 100n * 10n ** 18n;
    await token.write.approve([spenderAddress, allowed], { account: creator.account });
    assert.equal(await token.read.allowance([creatorAddress, spenderAddress]), allowed);

    await token.write.transferFrom([creatorAddress, spenderAddress, allowed], {
      account: spender.account,
    });
    assert.equal(await token.read.allowance([creatorAddress, spenderAddress]), 0n);
    assert.equal(await token.read.balanceOf([spenderAddress]), amount + allowed);

    // перевод больше баланса невозможен
    await assert.rejects(
      token.write.transfer([spenderAddress, totalBalance], { account: spender.account }),
      /ERC20: transfer amount exceeds balance/,
    );
  });
});
