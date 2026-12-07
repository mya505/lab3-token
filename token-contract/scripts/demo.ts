// Демонстрация функций mint и transfer в сети Sepolia.
// Запуск: npx hardhat run scripts/demo.ts --network sepolia
import { network } from "hardhat";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const TOKEN = "0x849454784335647E3efF273c03D12513b656985e";

const main = async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();
  const [owner] = await viem.getWalletClients();
  const token = await viem.getContractAt("Token", TOKEN);

  // Второй тестовый адрес: только для демонстрации перевода и чеканки.
  const recipient = privateKeyToAccount(generatePrivateKey()).address;

  const mintHash = await token.write.mint([recipient, 10n * 10n ** 18n], {
    account: owner.account,
  });
  await publicClient.waitForTransactionReceipt({ hash: mintHash });

  const transferHash = await token.write.transfer([recipient, 5n * 10n ** 18n], {
    account: owner.account,
  });
  await publicClient.waitForTransactionReceipt({ hash: transferHash });

  console.log("recipient: ", recipient);
  console.log("mint tx:   ", mintHash);
  console.log("transfer tx:", transferHash);
  console.log("owner:     ", owner.account.address);
  console.log("owner balance:    ", await token.read.balanceOf([owner.account.address]));
  console.log("recipient balance:", await token.read.balanceOf([recipient]));
  console.log("totalSupply:      ", await token.read.totalSupply());
};

await main();
