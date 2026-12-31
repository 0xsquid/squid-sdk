import { ChainData, SquidData, Token } from "../../types";
import { Contract, RpcProvider } from "../../types/ethers";
import { Utils } from "./utils";

const mockedJsonRpcGetBalance = jest.fn();
const mockedJsonRpcBalanceOf = jest.fn();

jest.mock("ethers", () => ({
  ...jest.requireActual("ethers"),
  ethers: {
    ...jest.requireActual("ethers").ethers,
    JsonRpcProvider: class JsonRpcProvider {
      getBalance = mockedJsonRpcGetBalance;
    },
    Contract: class Contract {
      balanceOf = mockedJsonRpcBalanceOf;
    },
  },
}));

const mockedGetBalance = jest.fn();
const mockedProvider = {
  getBalance: mockedGetBalance,
} as unknown as RpcProvider;

const mockedBalanceOf = jest.fn();
const mockedAllowance = jest.fn();
const mockedContract = {
  balanceOf: mockedBalanceOf,
  allowance: mockedAllowance,
  symbol: jest.fn().mockResolvedValue("weth"),
} as unknown as Contract;

describe("ethers Utils", () => {
  const utils = new Utils();
  const sender = "0xD8005E8eDf656F8c9ee82287390B5A1eD8614211";
  const router = "0xce16F69375520ab01377ce7B88f5BA8C48F8D666";
  const amount = BigInt("100000000000000000");
  const fromChain = {
    chainId: "1",
    nativeCurrency: {
      symbol: "eth",
    },
  } as ChainData;

  beforeEach(() => {
    mockedGetBalance.mockClear();
    mockedBalanceOf.mockClear();
  });

  describe("validateNativeBalance method", () => {
    it("should return true if balance > amount", async () => {
      mockedGetBalance.mockResolvedValueOnce("100000000000000001");

      const result = await utils.validateNativeBalance({
        fromProvider: mockedProvider,
        sender: sender,
        amount: amount,
        fromChain: fromChain,
      });

      expect(mockedGetBalance).toHaveBeenCalledWith(sender);
      expect(result.isApproved).toBeTruthy();
    });

    it("should throw an error if balance < amount", async () => {
      mockedGetBalance.mockResolvedValueOnce("1000000000000000");

      try {
        await utils.validateNativeBalance({
          fromProvider: mockedProvider,
          sender: sender,
          amount: amount,
          fromChain: fromChain,
        });
      } catch (error: any) {
        expect(mockedGetBalance).toHaveBeenCalledWith(sender);
        expect(error.message).toBe(
          `Insufficient funds for account: ${sender} on chain ${fromChain.chainId}`,
        );
      }
    });
  });

  describe("validateTokenBalance method", () => {
    it("should return true if balance > amount", async () => {
      mockedBalanceOf.mockResolvedValueOnce("100000000000000001");

      const result = await utils.validateTokenBalance({
        fromTokenContract: mockedContract,
        sender: sender,
        amount: amount,
        fromChain: fromChain,
      });

      expect(mockedBalanceOf).toHaveBeenCalledWith(sender);
      expect(result.isApproved).toBeTruthy();
    });

    it("should throw an error if balance < amount", async () => {
      mockedBalanceOf.mockResolvedValueOnce("1000000000000000");

      try {
        await utils.validateTokenBalance({
          fromTokenContract: mockedContract,
          sender: sender,
          amount: amount,
          fromChain: fromChain,
        });
      } catch (error: any) {
        expect(mockedBalanceOf).toHaveBeenCalledWith(sender);
        expect(error.message).toBe(
          `Insufficient funds for account: ${sender} on chain ${fromChain.chainId}`,
        );
      }
    });
  });

  describe("validateAllowance method", () => {
    it("should return true if allowance > amount", async () => {
      mockedAllowance.mockResolvedValueOnce("100000000000000001");

      const hasAllowance = await utils.validateAllowance({
        fromTokenContract: mockedContract,
        sender: sender,
        amount: amount,
        router: router,
      });

      expect(mockedAllowance).toHaveBeenCalledWith(sender, router);
      expect(hasAllowance).toBeTruthy();
    });

    it("should return false if allowance < amount", async () => {
      mockedAllowance.mockResolvedValueOnce("1000000000000000");

      const hasAllowance = await utils.validateAllowance({
        fromTokenContract: mockedContract,
        sender: sender,
        amount: amount,
        router: router,
      });

      expect(mockedAllowance).toHaveBeenCalledWith(sender, router);
      expect(hasAllowance).toBeFalsy();
    });
  });

  describe("getGasData", () => {
    const mockedTransactionRequest = {
      gasLimit: "1",
      gasPrice: "2",
      maxPriorityFeePerGas: "3",
      maxFeePerGas: "4",
    } as SquidData;

    it("should return gas data without gas price", () => {
      const gasData = utils.getGasData({
        transactionRequest: mockedTransactionRequest,
      });

      expect(gasData).toEqual({
        gasLimit: gasData.gasLimit,
        maxPriorityFeePerGas: gasData.maxPriorityFeePerGas,
        maxFeePerGas: gasData.maxFeePerGas,
      });
    });

    it("should return gas data with gas price", () => {
      const gasData = utils.getGasData({
        transactionRequest: {
          gasLimit: mockedTransactionRequest.gasLimit,
          gasPrice: mockedTransactionRequest.gasPrice,
        } as SquidData,
      });

      expect(gasData).toEqual({
        gasLimit: gasData.gasLimit,
        gasPrice: gasData.gasPrice,
      });
    });

    it("should return gas data with overrides params", () => {
      const gasData = utils.getGasData({
        transactionRequest: mockedTransactionRequest,
        overrides: {
          gasLimit: "100000",
          maxPriorityFeePerGas: "33",
        },
      });

      expect(gasData).toEqual({
        gasLimit: gasData.gasLimit,
        maxPriorityFeePerGas: "33",
        maxFeePerGas: gasData.maxFeePerGas,
      });
    });
  });

  describe("getTokensBalanceWithoutMultiCall method", () => {
    const rpcUrls = { "314": "https://filecoin.rpc" };
    const filToken = {
      chainId: "314",
      address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
      symbol: "FIL",
      decimals: 18,
    } as Token;
    const usdcToken = {
      chainId: "314",
      address: "0x2421db204968A367CC2C866CD057fA754Cb84EdF",
      symbol: "USDC",
      decimals: 6,
    } as Token;

    beforeEach(() => {
      mockedJsonRpcGetBalance.mockReset();
      mockedJsonRpcBalanceOf.mockReset();
    });

    it("should return the native balance from the provider", async () => {
      mockedJsonRpcGetBalance.mockResolvedValueOnce(BigInt("2500000000000000000"));

      const balances = await utils.getTokensBalanceWithoutMultiCall([filToken], sender, rpcUrls);

      expect(mockedJsonRpcGetBalance).toHaveBeenCalledWith(sender);
      expect(mockedJsonRpcBalanceOf).not.toHaveBeenCalled();
      expect(balances).toEqual([
        {
          address: filToken.address,
          balance: "2500000000000000000",
          decimals: 18,
          symbol: "FIL",
          chainId: "314",
        },
      ]);
    });

    it("should return the token balance as a decimal string", async () => {
      mockedJsonRpcBalanceOf.mockResolvedValueOnce(BigInt(1000000));

      const balances = await utils.getTokensBalanceWithoutMultiCall([usdcToken], sender, rpcUrls);

      expect(mockedJsonRpcBalanceOf).toHaveBeenCalledWith(sender);
      expect(mockedJsonRpcGetBalance).not.toHaveBeenCalled();
      expect(balances).toEqual([
        {
          address: usdcToken.address,
          balance: "1000000",
          decimals: 6,
          symbol: "USDC",
          chainId: "314",
        },
      ]);
    });

    it("should leave out tokens whose balance can't be fetched", async () => {
      mockedJsonRpcGetBalance.mockRejectedValueOnce(new Error("RPC error"));
      mockedJsonRpcBalanceOf.mockResolvedValueOnce(BigInt(1000000));

      const balances = await utils.getTokensBalanceWithoutMultiCall(
        [filToken, usdcToken],
        sender,
        rpcUrls,
      );

      expect(balances.map(b => b.symbol)).toEqual(["USDC"]);
    });
  });
});
