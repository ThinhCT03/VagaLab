/**
 * The only way operator commands write to the terminal. The API takes labels and public values
 * (batch and card IDs, counts, paths, hashes, outcomes); there is deliberately no function that
 * accepts a credential. Tests capture lines through a memory writer.
 */
export type Io = {
  out(line: string): void;
  err(line: string): void;
};

export const consoleIo: Io = {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
};

export function memoryIo(): Io & { lines: string[]; errors: string[]; text(): string } {
  const lines: string[] = [];
  const errors: string[] = [];
  return {
    lines,
    errors,
    out: (line) => lines.push(line),
    err: (line) => errors.push(line),
    text: () => [...lines, ...errors].join("\n"),
  };
}

const LABEL_WIDTH = 18;

export function heading(io: Io, text: string): void {
  io.out(`SYNTHETIC · ${text}`);
}

export function field(io: Io, label: string, value: string | number): void {
  const dots = ".".repeat(Math.max(2, LABEL_WIDTH - label.length));
  io.out(`  ${label} ${dots} ${value}`);
}

export function note(io: Io, text: string): void {
  io.out(`  ${text}`);
}

export function next(io: Io, command: string): void {
  io.out(`next: ${command}`);
}

export function shortHash(hex: string): string {
  return hex.length > 12 ? `${hex.slice(0, 8)}…${hex.slice(-4)}` : hex;
}
