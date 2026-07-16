export const BRIDGE_CHANNEL = 'LEETSENSE_BRIDGE' as const;
export const ENGINE_PORT_NAME = 'lsp' as const;
export const MAX_DOCUMENT_LENGTH = 2_000_000;
export const MAX_REQUEST_ID_LENGTH = 128;

export interface CompletionParams {
  text: string;
  line: number;
  character: number;
}

export interface CompletionItem {
  label: string;
  kind: 'text';
  detail: string;
}

export interface CompletionResult {
  items: CompletionItem[];
}

interface BridgeRequestBase {
  channel: typeof BRIDGE_CHANNEL;
  direction: 'TO_EXTENSION';
  requestId: string;
}

export interface BridgeCompletionRequest extends BridgeRequestBase {
  type: 'COMPLETION';
  payload: CompletionParams;
}

export interface BridgePing extends BridgeRequestBase {
  type: 'PING';
}

export type BridgeRequest = BridgeCompletionRequest | BridgePing;

export interface BridgeResponse {
  channel: typeof BRIDGE_CHANNEL;
  direction: 'FROM_EXTENSION';
  requestId: string;
  response?: CompletionResult;
  error?: string;
  pong?: true;
}

export interface EnsureOffscreenMessage {
  type: 'ENSURE_OFFSCREEN';
}

export type EnsureOffscreenResponse =
  | { ok: true }
  | { ok: false; error: string };

export interface EngineRequest {
  id: string;
  method: 'completion';
  params: CompletionParams;
}

export interface EngineResponse {
  id: string;
  result?: CompletionResult;
  error?: string;
}

export type EngineFrame = EngineRequest | EngineResponse;

export function isBridgeRequest(value: unknown): value is BridgeRequest {
  if (
    !isRecord(value) ||
    value.channel !== BRIDGE_CHANNEL ||
    value.direction !== 'TO_EXTENSION' ||
    typeof value.requestId !== 'string' ||
    value.requestId.length === 0 ||
    value.requestId.length > MAX_REQUEST_ID_LENGTH
  ) {
    return false;
  }

  if (value.type === 'PING') return true;
  if (!isRecord(value.payload)) return false;

  return (
    value.type === 'COMPLETION' &&
    typeof value.payload.text === 'string' &&
    value.payload.text.length <= MAX_DOCUMENT_LENGTH &&
    isPosition(value.payload.line) &&
    isPosition(value.payload.character)
  );
}

export function isBridgeResponse(value: unknown): value is BridgeResponse {
  return (
    isRecord(value) &&
    value.channel === BRIDGE_CHANNEL &&
    value.direction === 'FROM_EXTENSION' &&
    typeof value.requestId === 'string' &&
    value.requestId.length > 0 &&
    value.requestId.length <= MAX_REQUEST_ID_LENGTH &&
    ((value.response !== undefined && isCompletionResult(value.response)) ||
      typeof value.error === 'string' ||
      value.pong === true)
  );
}

export function isEngineRequest(value: unknown): value is EngineRequest {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= MAX_REQUEST_ID_LENGTH &&
    value.method === 'completion' &&
    isRecord(value.params) &&
    typeof value.params.text === 'string' &&
    value.params.text.length <= MAX_DOCUMENT_LENGTH &&
    isPosition(value.params.line) &&
    isPosition(value.params.character)
  );
}

export function isEngineResponse(value: unknown): value is EngineResponse {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= MAX_REQUEST_ID_LENGTH &&
    ((value.result !== undefined && isCompletionResult(value.result)) ||
      typeof value.error === 'string')
  );
}

function isCompletionResult(value: unknown): value is CompletionResult {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.length <= 1_000 &&
    value.items.every(
      (item) =>
        isRecord(item) &&
        typeof item.label === 'string' &&
        item.label.length <= 1_000 &&
        item.kind === 'text' &&
        typeof item.detail === 'string' &&
        item.detail.length <= 4_000,
    )
  );
}

function isPosition(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
