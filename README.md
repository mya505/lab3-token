# Лабораторная работа 3 — токен ERC-20

Собственный токен стандарта ERC-20 с эмиссией создателю, владельцем и чеканкой новых
токенов, а также dApp для работы с ним.

## Состав

| Каталог | Назначение |
| --- | --- |
| `token-contract/` | проект Hardhat 3: контракт `Token.sol`, тесты, модуль деплоя Hardhat Ignition |
| `token-ui/` | dApp на Next.js и web3.js: баланс, перевод, чеканка для владельца, добавление токена в MetaMask |

## Развёрнутый токен

- Адрес: `0x849454784335647E3efF273c03D12513b656985e`
- Сеть: Ethereum Sepolia (chainId `11155111`)
- Имя и символ: `LabaToken` (`LAB3`), 18 знаков после запятой, эмиссия 100 000 LAB3
- Владелец (он же аккаунт-создатель): `0x21Bec79859eA7C1C696B70Fd324220C55d9ECE02`
- Верифицированный исходный код (Etherscan, Exact Match): https://sepolia.etherscan.io/address/0x849454784335647E3efF273c03D12513b656985e#code
- Верифицированный исходный код (Blockscout): https://eth-sepolia.blockscout.com/address/0x849454784335647E3efF273c03D12513b656985e#code
- Верифицированный исходный код (Sourcify): https://repo.sourcify.dev/11155111/0x849454784335647E3efF273c03D12513b656985e

## Запуск

```bash
cd token-contract
npm install
npm add @openzeppelin/contracts
npx hardhat test

export SEPOLIA_RPC_URL="https://ethereum-sepolia-rpc.publicnode.com"
export SEPOLIA_PRIVATE_KEY="0x..."   # переменная окружения, в репозиторий не попадает
npx hardhat ignition deploy --network sepolia ignition/modules/Token-deploy.ts
npx hardhat build --build-profile production   # деплой шёл с оптимизатором
npx hardhat verify sourcify --network sepolia 0x849454784335647E3efF273c03D12513b656985e \
  "LabaToken" "LAB3" 100000000000000000000000
export ETHERSCAN_API_KEY="..."                   # ключ Etherscan, в репозиторий не попадает
npx hardhat verify etherscan --build-profile production --network sepolia \
  0x849454784335647E3efF273c03D12513b656985e "LabaToken" "LAB3" 100000000000000000000000
```

```bash
cd token-ui
npm install
npm run dev
```

Интерфейс откроется на http://127.0.0.1:3000. Данные о токене и баланс читаются через
публичный RPC-узел Sepolia, поэтому работают и без кошелька; перевод и чеканка требуют
подписи транзакции в MetaMask (сеть Sepolia).

## Возможности dApp

1. Просмотр параметров токена: имя, символ, `decimals`, `totalSupply`, адрес владельца.
2. Баланс подключённого аккаунта и проверка баланса любого адреса.
3. Перевод токенов функцией `transfer` с учётом `decimals`.
4. Чеканка токенов функцией `mint` — кнопка доступна только владельцу контракта.
5. Добавление токена в кошелёк кнопкой `wallet_watchAsset` (EIP-747).
