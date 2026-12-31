import axios, { AxiosInstance, isAxiosError } from "axios";
import { omit } from "lodash";

import { HttpResponse, RequestConfig } from "../types";

export default class HttpAdapter {
  axios: AxiosInstance;

  constructor(config: RequestConfig) {
    this.axios = axios.create({
      ...omit(config, ["config"]),
      baseURL: config?.baseURL,
      timeout: config?.timeout,
    });

    if (config) {
      this.setConfig(config);
    }
  }

  setConfig(config: RequestConfig) {
    if (!config) throw new Error("config object undefined");
    this.axios = axios.create(config);

    // use the API's error message instead of axios' "Request failed with status code ..."
    this.axios.interceptors.response.use(undefined, error => {
      if (isAxiosError(error) && typeof error.response?.data?.message === "string") {
        error.message = error.response.data.message;
      }

      return Promise.reject(error);
    });
  }

  get = async (url: string, config?: { [key: string]: any }): Promise<HttpResponse> => {
    return await this.axios.get(url, config);
  };

  post = async (
    url: string,
    data: { [key: string]: any },
    config?: { [key: string]: any },
  ): Promise<HttpResponse> => {
    return await this.axios.post(url, data, config);
  };
}
