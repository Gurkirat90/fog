// Single-writer local checkpoint used by the operator replay. The domain stays free of Node APIs.
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ObservationLog } from '../domain/history.js';

export function saveHistory(path: string, history: ObservationLog): void {
  const scratch = mkdtempSync(join(dirname(path), '.fog-history-'));
  try {
    const temp = join(scratch, 'events.json');
    writeFileSync(temp, JSON.stringify(history.records()) + '\n');
    renameSync(temp, path);
  } finally {
    rmSync(scratch, {recursive: true, force: true});
  }
}
export function loadHistory(path: string): ObservationLog {
  return new ObservationLog(JSON.parse(readFileSync(path, 'utf8')));
}
