import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Модуль деплоя токена в сеть Sepolia.
export default buildModule("LabaToken", (m) => {
  const token = m.contract("Token", ["LabaToken", "LAB3", 100000n * BigInt(1e18)]);

  return { token };
});
