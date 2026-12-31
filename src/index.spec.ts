import { ChainData, ChainType, Squid, Token } from "./index";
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

  describe("getStatus", () => {
    jest.setTimeout(10000); // increase timeout for slow tests to 10 seconds

    it.skip("should return 404 error if transactionId is invalid", async () => {
      try {
        await squid.getStatus({
          requestId: "1643a99ae59c3f5164ed120812f00e38",
          integratorId: testIntegratorId,
          transactionId: "0x",
          quoteId: "123",
        });

        expect(true).toBe(false); // should fail before reaching here
      } catch (error) {
        expect(error.response.status).toEqual(404);
        expect(error.response.data.message).toEqual("No transaction found in axelarscan");
      }
    });

    it("should return 400 error if neither transactionId nor quoteId is provided", async () => {
      await expect(
        squid.getStatus({
          requestId: "0x",
          integratorId: testIntegratorId,
          transactionId: "",
          quoteId: "",
        }),
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { type: "SCHEMA_VALIDATION_ERROR" },
        },
      });
    });
  });
});
