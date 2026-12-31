import { AxiosError, AxiosHeaders } from "axios";

import { ChainData, ChainType, Squid, Token } from "./index";
import { GetStatus } from "./types";
import { isValidNumber } from "./utils/numbers";

let squid: Squid;
const testIntegratorId = "test-api";
const testBaseUrl = "https://api.uatsquidrouter.com/";

describe("Squid", () => {
  beforeAll(async () => {
    squid = new Squid({
      baseUrl: testBaseUrl,
      integratorId: testIntegratorId,
    });

    return await squid.init();
  });

  describe("getTokenPrice", () => {
    it("should return token price", async () => {
      const tokenPrice = await squid.getTokenPrice({
        tokenAddress: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
        chainId: "1",
      });

      expect(typeof tokenPrice).toEqual("number");
    });

    it("should return 400 error if token address is invalid", async () => {
      try {
        await squid.getTokenPrice({
          tokenAddress: "0x",
          chainId: "1",
        });
      } catch (error) {
        expect(error.response.status).toEqual(400);
      }
    });

    it("should return 400 error if chain id is invalid", async () => {
      try {
        await squid.getTokenPrice({
          tokenAddress: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
          chainId: "",
        });
      } catch (error) {
        expect(error.response.status).toEqual(400);
      }
    });
  });

  describe("getMultipleTokensPrice", () => {
    it("should return price for multiple tokens", async () => {
      const tokensWithPrice = await squid.getMultipleTokensPrice({
        chainId: "1",
      });

      expect(tokensWithPrice.every(tokenPrice => isValidNumber(tokenPrice.usdPrice))).toBe(true);
    });
  });

  describe("getRoute", () => {
    it.skip("should return route", async () => {
      const { route, integratorId, requestId } = await squid.getRoute({
        fromChain: "1",
        toChain: "56",
        fromToken: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
        toToken: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
        fromAddress: "0x95222290dd7278aa3ddd389cc1e1d165cc4bafe5",
        toAddress: "0x95222290dd7278aa3ddd389cc1e1d165cc4bafe5",
        fromAmount: "1000000000000000000",
        slippage: 1.5,
      });

      expect(route.estimate).toBeDefined();
      expect(route.params).toBeDefined();
      expect(integratorId).toEqual(testIntegratorId);
      expect(requestId).toBeDefined();
    });

    it("should return 400 error if from or to address not provided", async () => {
      try {
        await squid.getRoute({
          fromChain: "1",
          toChain: "56",
          fromToken: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
          toToken: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE",
          fromAmount: "5000000000000",
          slippage: 1.5,
        });
      } catch (error) {
        expect(error.response.status).toEqual(400);
      }
    });
  });

  describe("getStatus", () => {
    jest.setTimeout(10000); // increase timeout for slow tests to 10 seconds

    const filledTxId = "0x75b6e9224bd88819e3eb8fca9fa34b4664a1d688dd6bc83a8289570c81afa13d";
    const filledQuoteId = "028f9e75597c13b1b1733955aab2c485";
    const refundedOrderHash = "0x005162739d6d82d9da13cd80c5edf64f672895dc727be518343c1a577cefb127";

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("should return the status of a filled Squid Intents order", async () => {
      const status = await squid.getStatus({ transactionId: filledTxId, quoteId: filledQuoteId });

      expect(status).toMatchObject({
        status: "success",
        transactionId: filledTxId,
        quoteId: filledQuoteId,
      });
      expect(status.actions?.map(action => action.type)).toEqual(["CORAL_DEPOSIT", "CORAL_FILL"]);
      expect(status.destinationTxHash).toBeDefined();
      expect(status.requestId).toBeDefined();
    });

    it("should return the status of a Squid Intents order by orderHash", async () => {
      const status = await squid.getStatus({ orderHash: refundedOrderHash });

      expect(status).toMatchObject({ status: "refunded", orderHash: refundedOrderHash });
      expect(status.actions?.map(action => action.type)).toEqual([
        "CORAL_DEPOSIT",
        "CORAL_FILL",
        "CORAL_REFUND",
      ]);
    });

    it("should return not_found instead of throwing if the transaction isn't tracked", async () => {
      const status = await squid.getStatus({ transactionId: `0x${"ab".repeat(32)}` });

      expect(status).toMatchObject({ status: "not_found", message: "Transaction not found" });
      expect(status.requestId).toBeDefined();
    });

    it("should throw the API error for an invalid lookup key", async () => {
      await expect(squid.getStatus({ transactionId: "hello world" })).rejects.toMatchObject({
        response: {
          status: 400,
          data: { type: "SCHEMA_VALIDATION_ERROR" },
        },
      });
    });

    it("should throw without calling the API if no lookup key is provided", async () => {
      const get = jest.spyOn(squid["httpInstance"].axios, "get");

      await expect(squid.getStatus({ transactionId: "", quoteId: "" })).rejects.toThrow(
        "getStatus requires transactionId, quoteId or orderHash",
      );
      expect(get).not.toHaveBeenCalled();
    });

    it.each([
      { transactionId: filledTxId },
      { quoteId: filledQuoteId },
      { orderHash: refundedOrderHash },
    ])(
      "should throw without calling the API if the signature is sent without the pair: %o",
      async lookup => {
        const get = jest.spyOn(squid["httpInstance"].axios, "get");

        const params = {
          ...lookup,
          depositTxVerificationSignature: "0xabcd",
        } as unknown as GetStatus;

        await expect(squid.getStatus(params)).rejects.toThrow(
          "depositTxVerificationSignature requires both transactionId and quoteId",
        );
        expect(get).not.toHaveBeenCalled();
      },
    );

    it("should only send the status lookup params", async () => {
      const get = jest
        .spyOn(squid["httpInstance"].axios, "get")
        .mockResolvedValue({ data: { status: "in_progress" }, headers: {} });

      await squid.getStatus({
        transactionId: filledTxId,
        quoteId: filledQuoteId,
        depositTxVerificationSignature: "0xabcd",
      });

      expect(get).toHaveBeenCalledWith("/v3/status", {
        params: {
          transactionId: filledTxId,
          quoteId: filledQuoteId,
          orderHash: undefined,
          depositTxVerificationSignature: "0xabcd",
        },
      });
    });

    it("should rethrow a 404 that isn't a status body", async () => {
      const error = new AxiosError("Not Found", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 404,
        statusText: "Not Found",
        data: "<html>Not Found</html>",
        headers: {},
        config: { headers: new AxiosHeaders() },
      });
      jest.spyOn(squid["httpInstance"].axios, "get").mockRejectedValue(error);

      await expect(squid.getStatus({ transactionId: filledTxId })).rejects.toBe(error);
    });
  });
});

describe("getAllBalances", () => {
  const evmAddress = "0xD8005E8eDf656F8c9ee82287390B5A1eD8614211";
  const cosmosAddresses = [{ coinType: 118, chainId: "osmosis-1", address: "osmo1" }];
  let sdk: Squid;
  let getEvmBalances: jest.SpyInstance;
  let getCosmosBalances: jest.SpyInstance;

  beforeEach(() => {
    sdk = new Squid({ integratorId: testIntegratorId });
    sdk.chains = [
      { chainId: "1", chainType: ChainType.EVM },
      { chainId: "osmosis-1", chainType: ChainType.COSMOS },
      { chainId: "solana-mainnet-beta", chainType: ChainType.SOLANA },
    ] as ChainData[];
    getEvmBalances = jest.spyOn(sdk, "getEvmBalances").mockResolvedValue([]);
    getCosmosBalances = jest.spyOn(sdk, "getCosmosBalances").mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should fetch balances on all chains if no chain ids are provided", async () => {
    await sdk.getAllBalances({ evmAddress, cosmosAddresses });

    expect(getEvmBalances).toHaveBeenCalledWith({ chains: [], userAddress: evmAddress });
    expect(getCosmosBalances).toHaveBeenCalledWith({ addresses: cosmosAddresses, chainIds: [] });
  });

  it("should only fetch evm balances on the requested evm chains", async () => {
    await sdk.getAllBalances({ chainIds: [1], evmAddress, cosmosAddresses });

    expect(getEvmBalances).toHaveBeenCalledWith({ chains: ["1"], userAddress: evmAddress });
    expect(getCosmosBalances).not.toHaveBeenCalled();
  });

  it("should only fetch cosmos balances on the requested cosmos chains", async () => {
    await sdk.getAllBalances({ chainIds: ["osmosis-1"], evmAddress, cosmosAddresses });

    expect(getEvmBalances).not.toHaveBeenCalled();
    expect(getCosmosBalances).toHaveBeenCalledWith({
      addresses: cosmosAddresses,
      chainIds: ["osmosis-1"],
    });
  });

  it("should not fetch any balances if none of the requested chains are evm or cosmos", async () => {
    const balances = await sdk.getAllBalances({
      chainIds: ["solana-mainnet-beta", "unknown-chain"],
      evmAddress,
      cosmosAddresses,
    });

    expect(getEvmBalances).not.toHaveBeenCalled();
    expect(getCosmosBalances).not.toHaveBeenCalled();
    expect(balances).toEqual({ evmBalances: [], cosmosBalances: [] });
  });
});

describe("getFromAmount", () => {
  const fromToken = { chainId: "1", address: "0xfrom", usdPrice: 4 } as Token;
  const toToken = { chainId: "1", address: "0xto", usdPrice: 1 } as Token;
  let sdk: Squid;
  let getTokenPrice: jest.SpyInstance;

  beforeEach(() => {
    sdk = new Squid({ integratorId: testIntegratorId });
    getTokenPrice = jest.spyOn(sdk, "getTokenPrice");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should use real-time prices", async () => {
    getTokenPrice.mockResolvedValueOnce(2).mockResolvedValueOnce(1);

    const fromAmount = await sdk.getFromAmount({
      fromToken,
      toToken,
      toAmount: "10",
      slippagePercentage: 0,
    });

    expect(Number(fromAmount)).toBeCloseTo(5);
  });

  it("should use the price at initialization if getting the real-time price fails", async () => {
    getTokenPrice.mockRejectedValueOnce(new Error("Network Error")).mockResolvedValueOnce(1);

    const fromAmount = await sdk.getFromAmount({
      fromToken,
      toToken,
      toAmount: "10",
      slippagePercentage: 0,
    });

    expect(Number(fromAmount)).toBeCloseTo(2.5);
  });

  it("should throw if there is no price to fall back to", async () => {
    const error = new Error("Valid token price not found");
    getTokenPrice.mockRejectedValueOnce(error).mockResolvedValueOnce(1);

    await expect(
      sdk.getFromAmount({
        fromToken: { ...fromToken, usdPrice: undefined },
        toToken,
        toAmount: "10",
      }),
    ).rejects.toBe(error);
  });

  it("should use the price at initialization if the real-time price is 0", async () => {
    getTokenPrice.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    const fromAmount = await sdk.getFromAmount({
      fromToken,
      toToken,
      toAmount: "10",
      slippagePercentage: 0,
    });

    expect(Number(fromAmount)).toBeCloseTo(2.5);
  });

  it.each([
    ["from token", { ...fromToken, usdPrice: 0 }, toToken],
    ["to token", fromToken, { ...toToken, usdPrice: 0 }],
  ])(
    "should throw if the real-time price fails and the %s price at initialization is 0",
    async (_, from, to) => {
      const error = new Error("Network Error");
      getTokenPrice.mockRejectedValue(error);

      await expect(
        sdk.getFromAmount({ fromToken: from, toToken: to, toAmount: "10" }),
      ).rejects.toBe(error);
    },
  );

  it("should throw if both the real-time price and the price at initialization are 0", async () => {
    getTokenPrice.mockResolvedValue(0);

    await expect(
      sdk.getFromAmount({
        fromToken: { ...fromToken, usdPrice: 0 },
        toToken,
        toAmount: "10",
      }),
    ).rejects.toThrow("Valid token price not found for address 0xfrom on chain 1");
  });
});
