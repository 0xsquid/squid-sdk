import {
  RouteResponse as _RouteResponse,
  ChainData,
  DepositAddressResponse,
  RouteRequest,
  Token,
} from "@0xsquid/squid-types";
import { SigningStargateClient } from "@cosmjs/stargate";

import { Wallet } from "@project-serum/anchor";
import { VersionedTransaction } from "@solana/web3.js";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx";
import { Contract, EvmWallet, GasData, RpcProvider, TransactionResponse } from "./ethers";
import { SuiTxResponse, SuiSigner } from "./sui";

export * from "@0xsquid/squid-types";
export * from "./cosmos";
export * from "./ethers";
export * from "./sui";
export * from "./http";

export type LogLevel = "info" | "error" | "debug";

export type Config = {
  apiKey?: string;
  baseUrl?: string;
  executionSettings?: {
    infiniteApproval?: boolean;
  };
  logging?: boolean;
  logLevel?: LogLevel;
  integratorId: string;
  timeout?: number;
};

export type OverrideParams = GasData;

export type ExecutionSettings = {
  infiniteApproval?: boolean;
};

export type CosmosSigner = SigningStargateClient;

export interface PhantomSigner {
  signAndSendTransaction(tx: VersionedTransaction): { signature: string };
}

export type SolanaSigner = Wallet | PhantomSigner;

export type ExecuteRoute = {
  signer: EvmWallet | CosmosSigner | SolanaSigner | SuiSigner;
  route: _RouteResponse["route"];
  executionSettings?: ExecutionSettings;
  overrides?: OverrideParams;
  bypassBalanceChecks?: boolean;
  signerAddress?: string; // cosmos specific
};

export type RouteResponse = _RouteResponse & {
  requestId?: string;
  integratorId?: string;
};

export type SolanaTxResponse = {
  tx: string;
};

export type TransactionResponses =
  | TransactionResponse
  | TxRaw
  | DepositAddressResponse
  | SolanaTxResponse
  | SuiTxResponse;

type OpenString = string & Record<never, never>;

type StatusLookup =
  | { transactionId: string; quoteId?: string; orderHash?: string }
  | { transactionId?: string; quoteId: string; orderHash?: string }
  | { transactionId?: string; quoteId?: string; orderHash: string };

export type GetStatus =
  | (StatusLookup & { depositTxVerificationSignature?: undefined })
  | {
      transactionId: string;
      quoteId: string;
      orderHash?: string;
      depositTxVerificationSignature?: string;
    };

export type RouteParamsPopulated = Omit<
  RouteRequest,
  "fromChain" | "toChain" | "fromToken" | "toToken"
> & {
  fromChain: ChainData;
  toChain: ChainData;
  fromToken: Token;
  toToken: Token;
  fromAmount: string;
  fromTokenContract: Contract | undefined;
  fromProvider: RpcProvider;
  fromIsNative: boolean;
};

export type YupError = {
  path: string;
  message: string;
};

export type ApiBasicResponse = {
  error?: string | YupError[] | any;
  errorType?: string;
};

export type StatusValue =
  | "not_found"
  | "in_progress"
  | "in_progress_delayed"
  | "needs_gas"
  | "success"
  | "partial_success"
  | "failed"
  | "refunded"
  | OpenString;

type StatusBridgeType =
  | "axelar-gmp"
  | "axelar-its"
  | "immutable-token-bridge"
  | "cctp"
  | "noble-cctp"
  | "cctp-v2"
  | "chainflip"
  | "relay"
  | "ibc"
  | OpenString;

type StatusChain = {
  chainId: string;
  chainName?: string;
  address?: string;
};

export type StatusAction = {
  index: number;
  type:
    | "CHAIN_TX"
    | "CORAL_DEPOSIT"
    | "CORAL_FILL"
    | "CORAL_REFUND"
    | "AXELAR_BRIDGE"
    | "CCTP_BRIDGE"
    | "CCTP_V2_BRIDGE"
    | "CHAINFLIP_BRIDGE"
    | "RELAY_BRIDGE"
    | "IBC_TRANSFER"
    | OpenString;
  status:
    | "NOT_STARTED"
    | "IN_PROGRESS"
    | "IN_PROGRESS_DELAYED"
    | "COMPLETED"
    | "FAILED"
    | "REFUNDED"
    | OpenString;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  role?: "SOURCE" | "DESTINATION" | "TRANSIENT" | OpenString;
  chainId?: string;
  txHash?: string;
  fromChainId?: string;
  toChainId?: string;
  sourceTxHash?: string;
  destTxHash?: string;
  provider?: string;
  bridgeType?: StatusBridgeType;
  gasPaidAmount?: string;
  gasRefundAmount?: string;
  gasRefundTxHash?: string;
  hookOutcome?: "executed" | "refunded" | "rescued" | "unknown" | OpenString;
  explorerUrl?: string;
  swapId?: string;
  depositChannelId?: string;
};

export type StatusResponse = {
  status: StatusValue;
  message?: string;
  transactionId?: string;
  quoteId?: string;
  orderHash?: string;
  integratorId?: string;
  fromAddress?: string;
  toAddress?: string;
  fromToken?: string;
  toToken?: string;
  fromAmount?: string;
  toAmount?: string;
  fromChain?: StatusChain;
  toChain?: StatusChain;
  actions?: StatusAction[];
  allTxHashes?: string[];
  bridges?: StatusBridgeType[];
  destinationTxHash?: string;
  failedAtAction?: number;
  results?: {
    toAmountReceived?: string;
    toAmountReceivedUSD?: string;
    toTokenReceived?: string;
    totalDuration?: number; // seconds
    gasUsed?: {
      chainId: string;
      gasToken?: string;
      gasTokenDecimals?: number;
      gasAmount?: string;
      gasAmountUSD?: string;
      gasUsed?: string;
      gasPrice?: string;
      l1Fee?: string;
      paidBy?: "user" | "relayer" | "lp" | OpenString;
    }[];
  };
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string;
  requestId?: string;
};

export type TokenBalance = {
  symbol: string;
  address: string;
  decimals: number;
  balance: string;
  chainId: string | number;
};

export type CosmosAddress = {
  coinType: number;
  chainId: string;
  address: string;
};

export type CosmosBalance = {
  decimals: number;
  balance: string;
  denom: string;
  chainId: string;
};
