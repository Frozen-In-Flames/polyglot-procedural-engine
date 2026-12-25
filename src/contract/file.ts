// contract/file.ts - contract load/save/replay from a file path.
//
// This is the exact path the dev-kit hardware qualification
// checklist uses: reference contracts travel on removable media,
// load from a file path, replay, and must produce the exact
// recorded state hash. Errors are robust and named: a missing
// file, malformed JSON, an invalid contract, and a hash mismatch
// are four different failures and say so.
//
// Node only (fs). The browser path uses serializeContract /
// parseContractJson from ./index.js with the same byte form.

import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import {
  contractHash, parseContractJson, serializeContract, type WorldContract,
} from './index.js';
import { replayIntegrated } from './integrated.js';

export class ContractFileError extends Error {
  readonly kind: 'missing' | 'malformed-json' | 'invalid-contract' | 'hash-mismatch' | 'io';
  constructor(kind: ContractFileError['kind'], message: string) {
    super(message);
    this.name = 'ContractFileError';
    this.kind = kind;
  }
}

/** Save a contract to a path atomically (write temp, rename). */
export function saveContractFile(path: string, contract: WorldContract): { path: string; contractHash: string; bytes: number } {
  const text = serializeContract(contract);
  const tmp = `${path}.tmp`;
  try {
    writeFileSync(tmp, text, 'utf8');
    renameSync(tmp, path);
  } catch (e) {
    throw new ContractFileError('io', `contract file: cannot write ${path}: ${(e as Error).message}`);
  }
  return { path, contractHash: contractHash(contract), bytes: Buffer.byteLength(text, 'utf8') };
}

/** Load and validate a contract from a path. Nothing is coerced. */
export function loadContractFile(path: string): WorldContract {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') throw new ContractFileError('missing', `contract file: no file at ${path}`);
    throw new ContractFileError('io', `contract file: cannot read ${path}: ${(e as Error).message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new ContractFileError('malformed-json', `contract file: ${path} is not valid JSON: ${(e as Error).message}`);
  }
  try {
    return parseContractJson(JSON.stringify(parsed));
  } catch (e) {
    throw new ContractFileError('invalid-contract', `contract file: ${path} failed validation: ${(e as Error).message}`);
  }
}

export interface ContractFileReplay {
  path: string;
  contractHash: string;
  stateHash: string;
  ops: number;
}

/**
 * Load a contract file, replay it, and verify the exact state
 * hash when an expected hash is supplied (the qualification
 * checklist step). Integrated-world contracts replay through the
 * integrated runtime; other templates verify contract hash only
 * and say so via stateHash === contractHash.
 */
export function replayContractFile(path: string, expectedStateHash?: string): ContractFileReplay {
  const contract = loadContractFile(path);
  const template = contract.sheet.world.template;
  const hash = template === 'integrated-world'
    ? replayIntegrated(contract).hash
    : contractHash(contract);
  if (expectedStateHash !== undefined && hash !== expectedStateHash) {
    throw new ContractFileError(
      'hash-mismatch',
      `contract file: ${path} replayed to state hash ${hash}, expected ${expectedStateHash}`,
    );
  }
  return { path, contractHash: contractHash(contract), stateHash: hash, ops: contract.ops.length };
}
