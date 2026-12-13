export const MIGRATION_FILE: RegExp;
export function normalizeMigration(text: string): string;
export function migrationChecksum(text: string): string;
export function readMigrations(dir: string): { name: string; sha256: string }[];
