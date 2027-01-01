export type ScannerInstance = {
  stop: () => Promise<void>;
  clear: () => void;
};

export async function stopScannerInstance(
  scanner: ScannerInstance | null,
): Promise<void> {
  if (!scanner) return;

  try {
    await scanner.stop();
  } catch {
    // Cleanup must remain best-effort if the scanner is already stopped.
  }

  try {
    scanner.clear();
  } catch {
    // Cleanup must remain safe when clear is called more than once.
  }
}

export function isScannerSessionActive(
  session: number,
  activeSession: number,
): boolean {
  return session === activeSession;
}
