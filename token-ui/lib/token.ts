import tokenAbi from "./token-abi.json";

export const TOKEN_ADDRESS = "0x849454784335647E3efF273c03D12513b656985e";

export const SEPOLIA_CHAIN_ID = "0xaa36a7"; // 11155111
export const SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";
export const SEPOLIA_EXPLORER = "https://sepolia.etherscan.io";

export const tokenContractJson = tokenAbi;

export function shortenAddress(address: string): string {
  if (!address) return "";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Переводит количество токенов в целочисленные единицы контракта с учётом decimals. */
export function parseUnits(value: string, decimals: number): bigint {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error("Введите положительное число, например 12.5");
  }
  const [whole, fraction = ""] = normalized.split(".");
  if (fraction.length > decimals) {
    throw new Error(`У токена ${decimals} знаков после запятой, введите не больше`);
  }
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

/** Обратное преобразование целочисленных единиц контракта в число токенов. */
export function formatUnits(value: bigint | string, decimals: number, maxFractionDigits = 6): string {
  const raw = BigInt(value);
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fraction = (abs % base)
    .toString()
    .padStart(decimals, "0")
    .slice(0, maxFractionDigits)
    .replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${fraction ? `.${fraction}` : ""}`;
}

/** Разбивает целую часть числа пробелами для читаемости. */
export function groupThousands(value: string): string {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return fraction ? `${grouped}.${fraction}` : grouped;
}

export function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value.trim());
}

export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const candidate = error as { shortMessage?: string; message?: string };
    if (candidate.shortMessage) return candidate.shortMessage;
    if (candidate.message) return candidate.message;
  }
  return String(error);
}
