// SPDX-License-Identifier: MIT
pragma solidity >=0.8.17 <0.9.0;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "@openzeppelin/contracts/utils/Context.sol";

/// @title Токен стандарта ERC-20 с эмиссией и владельцем
/// @notice Контракт реализует обязательный интерфейс ERC-20 (IERC20) и
/// необязательный IERC20Metadata: имя, символ и число знаков после запятой.
/// Вся начальная эмиссия зачисляется создателю контракта, а дальше новые
/// токены может чеканить только владелец (owner).
contract Token is Context, IERC20, IERC20Metadata {
    mapping(address => uint256) private balances;
    mapping(address => mapping(address => uint256)) private allowances;

    string public override name;
    string public override symbol;
    uint8 public override decimals = 18;
    uint256 public override totalSupply;

    address public owner;

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    constructor(string memory _name, string memory _symbol, uint256 _totalSupply) {
        name = _name;
        symbol = _symbol;

        owner = _msgSender();

        // Сразу выдаём всю эмиссию создателю контракта. _transfer здесь не
        // подходит: у аккаунта address(0) нет баланса, а проверка
        // fromBalance >= amount не пропустит перевод. Поэтому баланс
        // назначается напрямую, но событие Transfer с from = address(0)
        // всё равно выбрасывается — так эмиссия видна кошелькам и индексаторам.
        totalSupply = _totalSupply;
        balances[owner] = _totalSupply;
        emit Transfer(address(0), owner, _totalSupply);

        emit OwnershipTransferred(address(0x0), owner);
    }

    modifier onlyOwner() {
        require(owner == _msgSender(), "Ownable: caller is not the owner");
        _;
    }

    function transferOwnership(address _newOwner) public virtual onlyOwner {
        require(_newOwner != address(0), "Ownable: new owner is the zero address");
        address oldOwner = owner;
        owner = _newOwner;
        emit OwnershipTransferred(oldOwner, _newOwner);
    }

    /// @notice Чеканит amount новых токенов на адрес _account.
    /// @dev Вызывать может только владелец контракта.
    function mint(address _account, uint256 amount) public onlyOwner {
        require(_account != address(0), "ERC20: mint to the zero address");

        totalSupply += amount;
        unchecked {
            balances[_account] += amount;
        }
        emit Transfer(address(0), _account, amount);
    }

    function balanceOf(address account) public view override returns (uint256) {
        return balances[account];
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        address from = _msgSender();
        _transfer(from, to, amount);
        return true;
    }

    function allowance(address _owner, address _spender)
        public
        view
        override
        returns (uint256)
    {
        return allowances[_owner][_spender];
    }

    function approve(address spender, uint256 amount) public override returns (bool) {
        address from = _msgSender();
        _approve(from, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount)
        public
        override
        returns (bool)
    {
        address spender = _msgSender();
        _spendAllowance(from, spender, amount);
        _transfer(from, to, amount);
        return true;
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(from != address(0), "ERC20: transfer from the zero address");
        require(to != address(0), "ERC20: transfer to the zero address");

        uint256 fromBalance = balances[from];
        require(fromBalance >= amount, "ERC20: transfer amount exceeds balance");

        unchecked {
            balances[from] = fromBalance - amount;
            balances[to] += amount;
        }

        emit Transfer(from, to, amount);
    }

    function _approve(address _owner, address _spender, uint256 _amount) internal {
        require(_owner != address(0), "ERC20: approve from the zero address");
        require(_spender != address(0), "ERC20: approve to the zero address");

        allowances[_owner][_spender] = _amount;
        emit Approval(_owner, _spender, _amount);
    }

    function _spendAllowance(address _owner, address _spender, uint256 _amount) internal {
        uint256 currentAllowance = allowance(_owner, _spender);
        if (currentAllowance != type(uint256).max) {
            require(currentAllowance >= _amount, "ERC20: insufficient allowance");
            unchecked {
                _approve(_owner, _spender, currentAllowance - _amount);
            }
        }
    }
}
