import type { PositionParams } from '../../../utils/protocol';
import type {
  JavaDiagnostic,
  JavaEngineResults,
  JavaFeature,
} from './java-engine';

export interface JavaBootRequest {
  type: 'boot';
  id: number;
  runtimeUrl: string;
  wasmUrl: string;
  classLibraryUrl: string;
}

export interface JavaDiagnosticsRequest {
  type: 'diagnostics';
  id: number;
  text: string;
}

export interface JavaFeatureRequest {
  type: 'feature';
  id: number;
  method: JavaFeature;
  text: string;
  position: PositionParams;
}

export type JavaWorkerRequest =
  | JavaBootRequest
  | JavaDiagnosticsRequest
  | JavaFeatureRequest;

export type JavaWorkerResult =
  | JavaDiagnostic[]
  | JavaEngineResults[JavaFeature]
  | null;

export type JavaWorkerResponse =
  | { id: number; result: JavaWorkerResult }
  | { id: number; error: string };
