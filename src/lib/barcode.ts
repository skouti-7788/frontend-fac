export function normalizeBarcode(value: string): string {
  return value.trim().replace(/[\s-]/g, "");
}

export function isValidBarcode(value: string): boolean {
  const barcode = normalizeBarcode(value);

  if (!/^\d+$/.test(barcode)) {
    return false;
  }

  if (![8, 12, 13].includes(barcode.length)) {
    return false;
  }

  if (barcode.length === 8) {
    return (
      hasValidGtinChecksum(barcode) ||
      (
        (barcode[0] === "0" || barcode[0] === "1") &&
        hasValidUpcEChecksum(barcode)
      )
    );
  }

  if (barcode.length === 12 || barcode.length === 13) {
    return hasValidGtinChecksum(barcode);
  }

  return barcode.length === 8;
}

export function createScanDebouncer(intervalMilliseconds = 1500) {
  let lastValue = "";
  let lastAcceptedAt = 0;

  return (value: string, now = Date.now()): boolean => {
    const barcode = normalizeBarcode(value);
    if (!barcode) return false;

    if (
      barcode === lastValue &&
      now - lastAcceptedAt < intervalMilliseconds
    ) {
      return false;
    }

    lastValue = barcode;
    lastAcceptedAt = now;
    return true;
  };
}

function hasValidGtinChecksum(barcode: string): boolean {
  const sum = barcode
    .slice(0, -1)
    .split("")
    .reduce((total, digit, index) => {
      const factor = (barcode.length - index) % 2 === 0 ? 3 : 1;
      return total + Number(digit) * factor;
    }, 0);

  const checkDigit = Number(barcode.at(-1));
  return (10 - (sum % 10)) % 10 === checkDigit;
}

function hasValidUpcEChecksum(barcode: string): boolean {
  const digits = barcode.split("");
  const manufacturerAndItem = digits.slice(1, 7);
  const last = Number(digits[6]);

  let upcA: string;
  if (last <= 2) {
    upcA =
      digits[0] +
      manufacturerAndItem[0] +
      manufacturerAndItem[1] +
      digits[6] +
      "0000" +
      manufacturerAndItem[2] +
      manufacturerAndItem[3] +
      manufacturerAndItem[4];
  } else if (last === 3) {
    upcA =
      digits[0] +
      manufacturerAndItem[0] +
      manufacturerAndItem[1] +
      manufacturerAndItem[2] +
      "00000" +
      manufacturerAndItem[3] +
      manufacturerAndItem[4];
  } else if (last === 4) {
    upcA =
      digits[0] +
      manufacturerAndItem[0] +
      manufacturerAndItem[1] +
      manufacturerAndItem[2] +
      manufacturerAndItem[3] +
      "00000" +
      manufacturerAndItem[4];
  } else {
    upcA =
      digits[0] +
      manufacturerAndItem[0] +
      manufacturerAndItem[1] +
      manufacturerAndItem[2] +
      manufacturerAndItem[3] +
      manufacturerAndItem[4] +
      "0000" +
      digits[6];
  }

  return upcA.length === 11 && hasValidGtinChecksum(upcA + digits[7]);
}
