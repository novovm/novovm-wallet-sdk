export type ExternalConnectorErrorCode =
  | "HTTP_ERROR"
  | "RPC_ERROR"
  | "INVALID_RESPONSE"
  | "TRANSPORT_ERROR"
  | "UNSUPPORTED";

export class ExternalConnectorError extends Error {
  readonly connector: string;
  readonly code: ExternalConnectorErrorCode;
  readonly method?: string;
  readonly details?: unknown;

  constructor(input: {
    connector: string;
    code: ExternalConnectorErrorCode;
    message: string;
    method?: string;
    details?: unknown;
  }) {
    super(input.message);
    this.name = "ExternalConnectorError";
    this.connector = input.connector;
    this.code = input.code;
    this.method = input.method;
    this.details = input.details;
  }
}

