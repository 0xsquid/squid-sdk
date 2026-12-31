import { AxiosError, AxiosHeaders } from "axios";

import { Squid } from "./index";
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
