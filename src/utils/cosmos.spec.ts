import { ChainData, ChainType } from "../types";
import { getCosmosChainsForChainIds } from "./cosmos";

describe("getCosmosChainsForChainIds", () => {
  const chains = [
    { chainId: "1", chainType: ChainType.EVM },
    { chainId: "10", chainType: ChainType.EVM },
    { chainId: "osmosis-1", chainType: ChainType.COSMOS },
    { chainId: "cosmoshub-4", chainType: ChainType.COSMOS },
  ] as ChainData[];

  const chainIdsOf = (result: ChainData[]) => result.map(c => c.chainId);

  it("should return all cosmos chains if no chain ids are provided", () => {
    const result = getCosmosChainsForChainIds({ chainIds: [], chains });

    expect(chainIdsOf(result)).toEqual(["osmosis-1", "cosmoshub-4"]);
  });

  it("should return only the requested cosmos chains", () => {
    const result = getCosmosChainsForChainIds({ chainIds: ["osmosis-1"], chains });

    expect(chainIdsOf(result)).toEqual(["osmosis-1"]);
  });

  it("should not return evm chains even if their chain ids are provided", () => {
    const result = getCosmosChainsForChainIds({ chainIds: ["10", "osmosis-1"], chains });

    expect(chainIdsOf(result)).toEqual(["osmosis-1"]);
  });

  it("should return no chains if only evm chain ids are provided", () => {
    const result = getCosmosChainsForChainIds({ chainIds: ["1", "10"], chains });

    expect(result).toEqual([]);
  });
});
