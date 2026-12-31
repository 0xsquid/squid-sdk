import { AxiosError, AxiosHeaders, InternalAxiosRequestConfig } from "axios";

import HttpAdapter from "./HttpAdapter";

describe("HttpAdapter", () => {
  const respondWith = (http: HttpAdapter, status: number, data: unknown) => {
    http.axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const response = { status, statusText: "", data, headers: {}, config };

      if (status >= 400) {
        throw new AxiosError(
          `Request failed with status code ${status}`,
          AxiosError.ERR_BAD_REQUEST,
          config,
          undefined,
          response,
        );
      }

      return response;
    };
  };

  let http: HttpAdapter;

  beforeEach(() => {
    http = new HttpAdapter({
      baseURL: "https://api.test/",
      headers: { "x-integrator-id": "test" },
    });
  });

  it("should use the API's error message", async () => {
    const data = {
      message: "fromAddress: undefined is not a valid from address",
      statusCode: 400,
      type: "SCHEMA_VALIDATION_ERROR",
    };
    respondWith(http, 400, data);

    const error = await http.post("v2/route", {}).catch(e => e);

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.message).toEqual("fromAddress: undefined is not a valid from address");
    expect(error.response.status).toEqual(400);
    expect(error.response.data).toEqual(data);
  });

  it("should keep axios' message if the response has no message", async () => {
    respondWith(http, 502, "<html>Bad Gateway</html>");

    const error = await http.get("v2/sdk-info").catch(e => e);

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.message).toEqual("Request failed with status code 502");
  });

  it("should keep the error of a request without a response", async () => {
    const networkError = new AxiosError("Network Error", AxiosError.ERR_NETWORK);
    http.axios.defaults.adapter = async () => {
      throw networkError;
    };

    await expect(http.get("v2/sdk-info")).rejects.toBe(networkError);
  });

  it("should send the configured headers", async () => {
    respondWith(http, 200, { ok: true });

    const response = await http.get("v2/sdk-info");

    expect(response.data).toEqual({ ok: true });
    expect(AxiosHeaders.from(response.config.headers).get("x-integrator-id")).toEqual("test");
  });
});
