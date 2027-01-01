"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./app-shell";
import { useLanguage } from "@/lib/i18n";
import { createScanDebouncer, normalizeBarcode } from "@/lib/barcode";
import {
  isScannerSessionActive,
  stopScannerInstance,
  type ScannerInstance,
} from "@/lib/scanner-cleanup";

type BarcodeDetectorResult = {
  rawValue: string;
};

type BarcodeDetectorInstance = {
  detect(source: VideoFrame | HTMLVideoElement): Promise<BarcodeDetectorResult[]>;
};

type BarcodeDetectorConstructor = new (options: {
  formats: string[];
}) => BarcodeDetectorInstance;

type BarcodeDetectorGlobal = typeof globalThis & {
  BarcodeDetector?: BarcodeDetectorConstructor;
};

export default function BarcodeScanner({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}) {
  const { t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const scannerRef = useRef<ScannerInstance | null>(null);
  const sessionRef = useRef(0);
  const debounceRef = useRef(createScanDebouncer());
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    queueMicrotask(() => {
      setStatus(t("scanner.starting"));
      setError("");
    });
    const session = ++sessionRef.current;
    void startScanner(session);

    return () => {
      stopCamera();
    };
    // The scanner intentionally starts once per open transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function stopCamera() {
    sessionRef.current += 1;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (scannerRef.current) {
      const scanner = scannerRef.current;
      scannerRef.current = null;
      void stopScannerInstance(scanner);
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  function handleDetected(rawValue: string) {
    const barcode = normalizeBarcode(rawValue);
    if (!debounceRef.current(barcode)) return;
    onDetected(barcode);
  }

  async function startScanner(session: number) {
    if (
      window.location.protocol !== "https:" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
    ) {
      setStatus("");
      setError(t("scanner.httpsRequired"));
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("");
      setError(t("scanner.unsupported"));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
        },
      });
      if (session !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      const detectorGlobal = globalThis as BarcodeDetectorGlobal;
      if (detectorGlobal.BarcodeDetector && videoRef.current) {
        await startNativeScanner(detectorGlobal.BarcodeDetector, session);
      } else {
        await startFallbackScanner(session);
      }
    } catch (requestError) {
      if (session !== sessionRef.current) return;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStatus("");
      setError(cameraErrorMessage(requestError));
    }
  }

  async function startNativeScanner(
    Detector: BarcodeDetectorConstructor,
    session: number,
  ): Promise<void> {
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    await video.play();
    if (session !== sessionRef.current) return;

    const detector = new Detector({
      formats: ["ean_13", "ean_8", "upc_a", "upc_e"],
    });
    setStatus(t("scanner.scanning"));

    const scanFrame = async () => {
      if (session !== sessionRef.current) return;
      if (!video || video.readyState < 2) {
        frameRef.current = requestAnimationFrame(() => void scanFrame());
        return;
      }

      try {
        const results = await detector.detect(video);
        if (session !== sessionRef.current) return;
        const result = results.find((item) => normalizeBarcode(item.rawValue));
        if (result) handleDetected(result.rawValue);
      } catch {
        // A frame may be temporarily undecodable; keep the camera active.
      }

      frameRef.current = requestAnimationFrame(() => void scanFrame());
    };

    frameRef.current = requestAnimationFrame(() => void scanFrame());
  }

  async function startFallbackScanner(session: number): Promise<void> {
    if (session !== sessionRef.current) return;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    const { Html5Qrcode, Html5QrcodeSupportedFormats } =
      await import("html5-qrcode");
    if (session !== sessionRef.current) return;
    const element = document.getElementById("barcode-fallback-reader");
    if (!element) {
      setStatus("");
      setError(t("scanner.unavailable"));
      return;
    }

    const scanner = new Html5Qrcode("barcode-fallback-reader", {
      verbose: false,
      formatsToSupport: [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
      ],
      useBarCodeDetectorIfSupported: false,
    });
    scannerRef.current = scanner;

    const cameras = await Html5Qrcode.getCameras();
    if (session !== sessionRef.current) return;
    if (cameras.length === 0) {
      setStatus("");
      setError(t("scanner.noCamera"));
      return;
    }

    const rearCamera = cameras.find((camera) =>
      /back|rear|environment/i.test(camera.label),
    );

    try {
      await scanner.start(
        rearCamera?.id ?? cameras[0].id,
        {
          fps: 10,
          qrbox: { width: 280, height: 180 },
        },
        (decodedText) => {
          if (isScannerSessionActive(session, sessionRef.current)) {
            handleDetected(decodedText);
          }
        },
        () => undefined,
      );
    } catch (error) {
      if (!isScannerSessionActive(session, sessionRef.current)) {
        if (scannerRef.current === scanner) {
          scannerRef.current = null;
        }
        await stopScannerInstance(scanner);
        return;
      }
      throw error;
    }

    if (!isScannerSessionActive(session, sessionRef.current)) {
      if (scannerRef.current === scanner) {
        scannerRef.current = null;
      }
      await stopScannerInstance(scanner);
      return;
    }
    setStatus(t("scanner.scanning"));
  }

  function cameraErrorMessage(requestError: unknown): string {
    if (requestError instanceof DOMException) {
      if (requestError.name === "NotAllowedError") return t("scanner.permissionDenied");
      if (requestError.name === "NotFoundError") return t("scanner.noCamera");
      if (requestError.name === "NotReadableError") return t("scanner.cameraBusy");
      if (requestError.name === "OverconstrainedError") return t("scanner.cameraUnavailable");
    }

    return t("scanner.cameraError");
  }

  if (!open) return null;

  return (
    <div
      className="dialog-backdrop scanner-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <section
        className="scanner-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="barcode-scanner-title"
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">{t("scanner.eyebrow")}</span>
            <h2 id="barcode-scanner-title">{t("scanner.title")}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={t("common.close")}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="scanner-viewport">
          <video
            ref={videoRef}
            className="barcode-native-video"
            muted
            playsInline
            aria-label={t("scanner.cameraPreview")}
          />
          <div id="barcode-fallback-reader" className="barcode-fallback-reader" />
          <div className="scanner-guide" aria-hidden="true" />
        </div>

        {status && <p className="scanner-status" role="status">{status}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="dialog-actions">
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
          >
            {t("common.close")}
          </button>
        </div>
      </section>
    </div>
  );
}
