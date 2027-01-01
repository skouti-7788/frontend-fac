import { describe, expect, it } from "vitest";
import {
  createScanDebouncer,
  isValidBarcode,
  normalizeBarcode,
} from "./barcode";
import {
  isScannerSessionActive,
  stopScannerInstance,
  type ScannerInstance,
} from "./scanner-cleanup";

describe("barcode helpers", () => {
  it("normalizes whitespace and separators", () => {
    expect(normalizeBarcode(" 400-638 1333931 ")).toBe("4006381333931");
  });

  it("accepts supported barcode formats", () => {
    expect(isValidBarcode("4006381333931")).toBe(true);
    expect(isValidBarcode("96385074")).toBe(true);
    expect(isValidBarcode("036000291452")).toBe(true);
    expect(isValidBarcode("12345670")).toBe(true);
  });

  it("rejects malformed and invalid barcodes", () => {
    expect(isValidBarcode("123456")).toBe(false);
    expect(isValidBarcode("4006381333932")).toBe(false);
    expect(isValidBarcode("ABC123")).toBe(false);
    expect(isValidBarcode("96385075")).toBe(false);
  });

  it("debounces the same scan", () => {
    const debounce = createScanDebouncer(1500);

    expect(debounce("4006381333931", 1000)).toBe(true);
    expect(debounce("4006381333931", 2000)).toBe(false);
    expect(debounce("4006381333931", 2600)).toBe(true);
  });
});

describe("scanner cleanup", () => {
  it("rejects stale close and unmount sessions", () => {
    expect(isScannerSessionActive(2, 3)).toBe(false);
    expect(isScannerSessionActive(3, 3)).toBe(true);
  });

  it("stops and clears safely more than once", async () => {
    let stopCalls = 0;
    let clearCalls = 0;
    const scanner: ScannerInstance = {
      async stop() {
        stopCalls += 1;
      },
      clear() {
        clearCalls += 1;
      },
    };

    await stopScannerInstance(scanner);
    await stopScannerInstance(scanner);

    expect(stopCalls).toBe(2);
    expect(clearCalls).toBe(2);
  });

  it("tolerates scanner stop and clear failures", async () => {
    const scanner: ScannerInstance = {
      async stop() {
        throw new Error("already stopped");
      },
      clear() {
        throw new Error("already cleared");
      },
    };

    await expect(stopScannerInstance(scanner)).resolves.toBeUndefined();
  });
});
