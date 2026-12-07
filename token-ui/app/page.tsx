"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Web3 from "web3";
import {
  SEPOLIA_CHAIN_ID,
  SEPOLIA_EXPLORER,
  SEPOLIA_RPC_URL,
  TOKEN_ADDRESS,
  errorMessage,
  formatUnits,
  groupThousands,
  isAddress,
  parseUnits,
  shortenAddress,
  tokenContractJson,
} from "@/lib/token";

type EthereumProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

type TokenInfo = {
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: string;
  owner: string;
};

type TxState = { hash: string; action: string } | null;

export default function Home() {
  const [web3, setWeb3] = useState<Web3 | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [balanceAddress, setBalanceAddress] = useState("");
  const [balance, setBalance] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [mintTo, setMintTo] = useState("");
  const [mintAmount, setMintAmount] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tx, setTx] = useState<TxState>(null);

  // Чтение состояния контракта идёт через публичный RPC-узел, поэтому
  // информация о токене доступна и без подключённого кошелька.
  const reader = useMemo(
    () => new Web3(new Web3.providers.HttpProvider(SEPOLIA_RPC_URL) as never),
    [],
  );

  const contractOf = useCallback(
    (instance: Web3) => new instance.eth.Contract(tokenContractJson as never, TOKEN_ADDRESS),
    [],
  );

  const loadInfo = useCallback(async () => {
    try {
      const contract = contractOf(reader);
      const [name, symbol, decimals, totalSupply, owner] = (await Promise.all([
        contract.methods.name().call(),
        contract.methods.symbol().call(),
        contract.methods.decimals().call(),
        contract.methods.totalSupply().call(),
        contract.methods.owner().call(),
      ])) as unknown as [string, string, string, string, string];
      setInfo({
        name: String(name),
        symbol: String(symbol),
        decimals: Number(decimals),
        totalSupply: String(totalSupply),
        owner: String(owner),
      });
      setError(null);
    } catch (err) {
      setError(`Не удалось прочитать данные токена: ${errorMessage(err)}`);
    }
  }, [contractOf, reader]);

  const loadBalance = useCallback(
    async (address: string) => {
      if (!info) return;
      if (!isAddress(address)) {
        setError("Введите корректный адрес: 0x и 40 шестнадцатеричных символов.");
        setBalance(null);
        return;
      }
      try {
        const contract = contractOf(reader);
        const raw = (await contract.methods.balanceOf(address.trim()).call()) as string;
        setBalance(String(raw));
        setBalanceAddress(address.trim());
        setError(null);
      } catch (err) {
        setError(`Не удалось получить баланс: ${errorMessage(err)}`);
      }
    },
    [contractOf, info, reader],
  );

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const switchToSepolia = useCallback(async (provider: EthereumProvider) => {
    const chainId = (await provider.request({ method: "eth_chainId" })) as string;
    if (chainId.toLowerCase() === SEPOLIA_CHAIN_ID) return;
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID }],
      });
    } catch {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: SEPOLIA_CHAIN_ID,
            chainName: "Sepolia",
            nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [SEPOLIA_RPC_URL],
            blockExplorerUrls: [SEPOLIA_EXPLORER],
          },
        ],
      });
    }
  }, []);

  const handleConnect = useCallback(async () => {
    setError(null);
    const provider = window.ethereum;
    if (!provider) {
      setError("MetaMask не обнаружен. Установите расширение MetaMask и перезагрузите страницу.");
      return;
    }
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      await switchToSepolia(provider);
      const instance = new Web3(provider as never);
      setWeb3(instance);
      const current = accounts[0] ?? null;
      setAccount(current);
      if (current) await loadBalance(current);
    } catch (err) {
      setError(`Не удалось подключить кошелёк: ${errorMessage(err)}`);
    }
  }, [loadBalance, switchToSepolia]);

  useEffect(() => {
    const provider = window.ethereum;
    if (!provider) return;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[] | undefined;
      const current = accounts?.[0] ?? null;
      setAccount(current);
      if (current) void loadBalance(current);
      else {
        setWeb3(null);
        setBalance(null);
      }
    };

    provider.on?.("accountsChanged", handleAccountsChanged);
    return () => provider.removeListener?.("accountsChanged", handleAccountsChanged);
  }, [loadBalance]);

  const isOwner = useMemo(
    () => Boolean(account && info && account.toLowerCase() === info.owner.toLowerCase()),
    [account, info],
  );

  const formattedBalance = useMemo(
    () => (balance !== null && info ? groupThousands(formatUnits(balance, info.decimals)) : null),
    [balance, info],
  );

  const formattedTotal = useMemo(
    () => (info ? groupThousands(formatUnits(info.totalSupply, info.decimals)) : null),
    [info],
  );

  const sendTransfer = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError(null);
      setNotice(null);
      setTx(null);
      if (!web3 || !account) {
        setError("Сначала подключите кошелёк MetaMask.");
        return;
      }
      if (!info) return;
      if (!isAddress(transferTo)) {
        setError("Адрес получателя должен быть в формате 0x и 40 шестнадцатеричных символов.");
        return;
      }
      try {
        const amount = parseUnits(transferAmount, info.decimals);
        if (amount <= 0n) throw new Error("Сумма перевода должна быть больше нуля.");
        setBusy("transfer");
        const contract = contractOf(web3);
        const receipt = (await contract.methods
          .transfer(transferTo.trim(), amount.toString())
          .send({ from: account })) as unknown as { transactionHash?: string };
        setTx({ hash: receipt.transactionHash ?? "", action: "Перевод" });
        setTransferAmount("");
        await loadBalance(account);
        if (balanceAddress) await loadBalance(balanceAddress);
      } catch (err) {
        setError(`Перевод не выполнен: ${errorMessage(err)}`);
      } finally {
        setBusy(null);
      }
    },
    [account, balanceAddress, contractOf, info, loadBalance, transferTo, transferAmount, web3],
  );

  const sendMint = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setError(null);
      setNotice(null);
      setTx(null);
      if (!web3 || !account) {
        setError("Сначала подключите кошелёк MetaMask.");
        return;
      }
      if (!info) return;
      if (!isAddress(mintTo)) {
        setError("Адрес получателя должен быть в формате 0x и 40 шестнадцатеричных символов.");
        return;
      }
      try {
        const amount = parseUnits(mintAmount, info.decimals);
        if (amount <= 0n) throw new Error("Сумма чеканки должна быть больше нуля.");
        setBusy("mint");
        const contract = contractOf(web3);
        const receipt = (await contract.methods
          .mint(mintTo.trim(), amount.toString())
          .send({ from: account })) as unknown as { transactionHash?: string };
        setTx({ hash: receipt.transactionHash ?? "", action: "Чеканка" });
        setMintAmount("");
        await loadInfo();
        await loadBalance(account);
      } catch (err) {
        setError(`Чеканка не выполнена: ${errorMessage(err)}`);
      } finally {
        setBusy(null);
      }
    },
    [account, contractOf, info, loadBalance, loadInfo, mintAmount, mintTo, web3],
  );

  const addToWallet = useCallback(async () => {
    setError(null);
    setNotice(null);
    const provider = window.ethereum;
    if (!provider) {
      setError("MetaMask не обнаружен: добавить токен в кошелёк невозможно.");
      return;
    }
    if (!info) return;
    try {
      // EIP-747: запрос кошельку показывать токен и отслеживать его баланс.
      const added = await provider.request({
        method: "wallet_watchAsset",
        params: [
          {
            type: "ERC20",
            options: {
              address: TOKEN_ADDRESS,
              symbol: info.symbol,
              decimals: info.decimals,
              image: `${window.location.origin}/token.svg`,
            },
          },
        ] as unknown[],
      });
      if (added) setNotice(`Токен ${info.symbol} добавлен в MetaMask.`);
      else setNotice("Добавление токена отменено в кошельке.");
    } catch (err) {
      setError(`Кошелёк не поддержал добавление токена: ${errorMessage(err)}`);
    }
  }, [info]);

  const inputClass =
    "w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700";
  const labelClass = "text-sm font-medium";
  const primaryButton =
    "rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200";
  const secondaryButton =
    "rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900";
  const card = "rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950";

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-100">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-12">
        <header className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {info ? `${info.name} (${info.symbol})` : "Токен ERC-20"}
            </h1>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Токен в сети Sepolia, контракт{" "}
              <a
                className="underline underline-offset-2"
                href={`${SEPOLIA_EXPLORER}/address/${TOKEN_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
              >
                {shortenAddress(TOKEN_ADDRESS)}
              </a>
              .
            </p>
          </div>

          {account ? (
            <div className="flex flex-col items-start gap-1 sm:items-end">
              <span className="text-xs uppercase tracking-wide text-zinc-500">Подключён</span>
              <span className="rounded-full bg-zinc-200 px-3 py-1 font-mono text-xs dark:bg-zinc-800">
                {shortenAddress(account)}
              </span>
            </div>
          ) : (
            <button onClick={handleConnect} className={primaryButton}>
              Подключить MetaMask
            </button>
          )}
        </header>

        {error && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
            {notice}
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Имя", value: info?.name ?? "…" },
            { label: "Символ", value: info?.symbol ?? "…" },
            { label: "Знаков после запятой", value: info ? String(info.decimals) : "…" },
            { label: "Всего выпущено", value: formattedTotal ?? "…" },
          ].map((item) => (
            <div key={item.label} className={card}>
              <p className="text-xs uppercase tracking-wide text-zinc-500">{item.label}</p>
              <p className="mt-1 text-lg font-semibold">{item.value}</p>
            </div>
          ))}
        </section>

        <section className={`${card} flex flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Баланс</h2>
            <button
              onClick={addToWallet}
              className={secondaryButton}
              title="Запрос wallet_watchAsset (EIP-747)"
            >
              Добавить {info?.symbol ?? "токен"} в MetaMask
            </button>
          </div>

          {account && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Ваш баланс:{" "}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {formattedBalance ?? "…"} {info?.symbol ?? ""}
              </span>
            </p>
          )}

          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void loadBalance(balanceAddress);
            }}
          >
            <div className="flex flex-1 flex-col gap-2">
              <label className={labelClass} htmlFor="balance-address">
                Проверить баланс адреса
              </label>
              <input
                id="balance-address"
                value={balanceAddress}
                onChange={(event) => setBalanceAddress(event.target.value)}
                placeholder="0x…"
                className={`${inputClass} font-mono`}
              />
            </div>
            <button type="submit" className={primaryButton}>
              Показать
            </button>
          </form>

          {formattedBalance !== null && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {balanceAddress}: {formattedBalance} {info?.symbol ?? ""}
            </p>
          )}
        </section>

        <section className={`${card} flex flex-col gap-3`}>
          <h2 className="text-lg font-semibold">Перевод токенов</h2>
          <form onSubmit={sendTransfer} className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="transfer-to">
                Адрес получателя
              </label>
              <input
                id="transfer-to"
                value={transferTo}
                onChange={(event) => setTransferTo(event.target.value)}
                placeholder="0x…"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-1 flex-col gap-2">
                <label className={labelClass} htmlFor="transfer-amount">
                  Сумма в {info?.symbol ?? "токенах"}
                </label>
                <input
                  id="transfer-amount"
                  value={transferAmount}
                  onChange={(event) => setTransferAmount(event.target.value)}
                  placeholder="10"
                  inputMode="decimal"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={!account || busy === "transfer"} className={primaryButton}>
                {busy === "transfer" ? "Отправка…" : "Отправить"}
              </button>
            </div>
            {!account && (
              <p className="text-xs text-zinc-500">
                Для перевода подключите MetaMask: транзакцию подписывает владелец аккаунта.
              </p>
            )}
          </form>
        </section>

        <section className={`${card} flex flex-col gap-3`}>
          <h2 className="text-lg font-semibold">Чеканка новых токенов</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Доступна только владельцу контракта:{" "}
            <span className="font-mono text-xs">{info ? shortenAddress(info.owner) : "…"}</span>
            {account && !isOwner && " — ваш подключённый аккаунт владельцем не является."}
            {isOwner && " — это ваш аккаунт."}
          </p>
          <form onSubmit={sendMint} className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="mint-to">
                Адрес получателя новых токенов
              </label>
              <input
                id="mint-to"
                value={mintTo}
                onChange={(event) => setMintTo(event.target.value)}
                placeholder="0x…"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-1 flex-col gap-2">
                <label className={labelClass} htmlFor="mint-amount">
                  Сколько токенов создать
                </label>
                <input
                  id="mint-amount"
                  value={mintAmount}
                  onChange={(event) => setMintAmount(event.target.value)}
                  placeholder="1000"
                  inputMode="decimal"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={!isOwner || busy === "mint"} className={primaryButton}>
                {busy === "mint" ? "Чеканка…" : "Чеканить"}
              </button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Транзакции</h2>
            <button onClick={() => void loadInfo()} className={secondaryButton}>
              Обновить данные
            </button>
          </div>
          {tx ? (
            <p className="rounded-xl border border-zinc-200 bg-white p-4 text-sm shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              {tx.action} выполнена, хеш транзакции:{" "}
              <a
                className="underline underline-offset-2"
                href={`${SEPOLIA_EXPLORER}/tx/${tx.hash}`}
                target="_blank"
                rel="noreferrer"
              >
                {shortenAddress(tx.hash)}
              </a>
            </p>
          ) : (
            <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800">
              Здесь появится ссылка на транзакцию после перевода или чеканки.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
