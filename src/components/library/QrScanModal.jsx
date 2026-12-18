import React, { useEffect, useRef, useState } from "react";
import { Camera, Copy, ExternalLink, Eye, QrCode, StopCircle } from "lucide-react";
import {
  DEFAULT_QR_BASE_URL,
  DEFAULT_QR_ROUTE_PREFIX,
  QR_RESOLVER_STATUS,
  resolveScannedPayload,
  validateQrBaseUrl,
} from "../../utils/qrIdentity.js";
import { Button } from "../common/Button.jsx";
import { Field } from "../common/Field.jsx";
import { InlineAlert } from "../common/InlineAlert.jsx";
import { Modal } from "../common/Modal.jsx";
import { StatusChip } from "../common/StatusChip.jsx";

const DEDUPE_MS = 600;

const STATUS_CHIP_TONE = {
  resolved: "green",
  ambiguous: "amber",
  unknown: "amber",
  retired: "red",
  invalid: "red",
  offline_unresolved: "amber",
};

const STATUS_LABEL = {
  resolved: "Resolved",
  ambiguous: "Ambiguous match",
  unknown: "Unknown code",
  retired: "Retired token",
  invalid: "Invalid / blocked",
  offline_unresolved: "Offline (unresolved)",
};

const ENTITY_LABEL = {
  equipment_unit: "Equipment Unit",
  equipment_product: "Equipment Product",
  rack: "Rack",
  shelf: "Shelf",
  case: "Case",
  location: "Storage Location",
};

/**
 * Dual-purpose QR & barcode scanner modal for Sticker Studio (QR-02).
 * Accepts USB/Bluetooth keyboard-wedge scans, manual paste, or live camera scanning (when supported).
 * Always displays both SKU and approved URL without navigating away automatically.
 */
export function QrScanModal({
  isOpen,
  onClose,
  items = [],
  retiredTokens = [],
  settings = null,
  onViewEquipment,
  showToast,
}) {
  const [input, setInput] = useState("");
  const [result, setResult] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const lastScanRef = useRef({ raw: "", at: 0 });

  const approvedBaseUrl = settings?.qrBaseUrl || DEFAULT_QR_BASE_URL;
  const routePrefix = settings?.qrRoutePrefix || DEFAULT_QR_ROUTE_PREFIX;
  const allowLocalhost = settings?.qrResolverStatus === QR_RESOLVER_STATUS.staging;

  const stopCamera = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraError("");
    }
    return () => stopCamera();
  }, [isOpen]);

  // The <video> mounts in the render that setCameraActive(true) schedules, so videoRef is still null inside
  // startCamera. Attach the stream here instead, once the element exists.
  useEffect(() => {
    if (!cameraActive) return undefined;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return undefined;
    let attached = true;
    const attach = async () => {
      try {
        video.srcObject = stream;
        await video.play();
      } catch (err) {
        if (!attached) return;
        stopCamera();
        setCameraError(err?.message || "Could not open camera.");
      }
    };
    attach();
    return () => {
      attached = false;
    };
  }, [cameraActive]);

  const evaluateScan = (raw) => {
    const cleaned = String(raw ?? "").trim();
    if (!cleaned) return;
    const now = Date.now();
    if (lastScanRef.current.raw === cleaned && now - lastScanRef.current.at < DEDUPE_MS) {
      return;
    }
    lastScanRef.current = { raw: cleaned, at: now };
    const resolved = resolveScannedPayload(cleaned, {
      items,
      retiredTokens,
      approvedBaseUrl,
      routePrefix,
      allowLocalhost,
      role: "staff",
      offline: typeof navigator !== "undefined" && navigator.onLine === false,
    });
    setResult(resolved);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    evaluateScan(input);
    setInput("");
    inputRef.current?.focus();
  };

  const startCamera = async () => {
    setCameraError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not available in this browser or device. Use keyboard-wedge or paste input.");
      return;
    }
    if (typeof window === "undefined" || typeof window.BarcodeDetector === "undefined") {
      setCameraError(
        "Live QR camera detection is not supported in this runtime. Use a USB/Bluetooth scanner or paste the scanned URL/SKU."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setCameraActive(true);
      const detector = new window.BarcodeDetector({ formats: ["qr_code", "code_128"] });
      scanTimerRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes?.[0]?.rawValue) {
            evaluateScan(codes[0].rawValue);
            stopCamera();
          }
        } catch {
          // Ignore single-frame detection errors
        }
      }, 250);
    } catch (err) {
      stopCamera();
      setCameraError(err?.message || "Could not open camera.");
    }
  };

  const copyText = async (value, label) => {
    if (!value) return;
    try {
      await navigator.clipboard?.writeText(value);
      showToast?.(`${label} copied.`);
    } catch {
      showToast?.(`Could not copy ${label.toLowerCase()}.`, "error");
    }
  };

  const openApprovedLink = (url) => {
    if (!url) return;
    try {
      const parsed = new URL(url);
      const baseCheck = validateQrBaseUrl(approvedBaseUrl, { allowLocalhost });
      if (!baseCheck.ok || parsed.origin.toLowerCase() !== baseCheck.origin) {
        showToast?.("Blocked opening unapproved URL.", "error");
        return;
      }
      window.open(parsed.toString(), "_blank", "noopener,noreferrer");
    } catch {
      showToast?.("Invalid URL.", "error");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Scan QR or SKU"
      size="md"
      initialFocus={inputRef}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="dsg-stack" data-testid="qr-scan-modal">
        <form onSubmit={handleSubmit} className="dsg-stack">
          <Field
            label="Scan with USB/Bluetooth scanner or paste QR URL / SKU"
            help="Accepts dual-purpose HTTPS links (/e/<token>), legacy shop links, or raw SKUs. Does not navigate away automatically."
          >
            <div style={{ display: "flex", gap: 8 }}>
              <input
                ref={inputRef}
                className="ui-input"
                data-testid="qr-scan-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="https://babinrentals.com/e/... or CAM-FX3-01"
                autoComplete="off"
                spellCheck={false}
              />
              <Button type="submit" leftIcon={<QrCode size={16} />}>
                Resolve
              </Button>
            </div>
          </Field>
        </form>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {!cameraActive ? (
            <Button variant="secondary" size="sm" leftIcon={<Camera size={15} />} onClick={startCamera}>
              Use camera scanner
            </Button>
          ) : (
            <Button variant="danger" size="sm" leftIcon={<StopCircle size={15} />} onClick={stopCamera}>
              Stop camera
            </Button>
          )}
        </div>

        {cameraError && <InlineAlert tone="warn">{cameraError}</InlineAlert>}

        {cameraActive && (
          <video
            ref={videoRef}
            muted
            playsInline
            style={{ width: "100%", maxHeight: 220, borderRadius: 8, background: "#000", objectFit: "cover" }}
          />
        )}

        {result && (
          <div
            data-testid="qr-scan-result"
            style={{
              padding: 12,
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--surface-2, rgba(0,0,0,0.03))",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <StatusChip tone={STATUS_CHIP_TONE[result.status] || "amber"} data-testid="qr-scan-status">
                {STATUS_LABEL[result.status] || result.status}
              </StatusChip>
              {result.entityType && (
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  {ENTITY_LABEL[result.entityType] || result.entityType}
                </span>
              )}
            </div>

            {result.status === "resolved" ? (
              <div className="dsg-stack">
                <div>
                  <strong data-testid="qr-scan-name" style={{ fontSize: 15 }}>
                    {result.name}
                  </strong>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    <span>SKU: </span>
                    <code data-testid="qr-scan-sku" style={{ fontWeight: 700 }}>
                      {result.sku}
                    </code>
                    {result.serialNumber && (
                      <span style={{ marginLeft: 10, color: "var(--muted)" }}>S/N {result.serialNumber}</span>
                    )}
                  </div>
                  {result.url && (
                    <div style={{ fontSize: 12, marginTop: 4, wordBreak: "break-all" }}>
                      <span>Link: </span>
                      <code data-testid="qr-scan-url">{result.url}</code>
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {result.sku && (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Copy size={14} />}
                      onClick={() => copyText(result.sku, "SKU")}
                    >
                      Copy SKU
                    </Button>
                  )}
                  {result.url && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Copy size={14} />}
                        onClick={() => copyText(result.url, "Link")}
                      >
                        Copy Link
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<ExternalLink size={14} />}
                        onClick={() => openApprovedLink(result.url)}
                      >
                        Open Link
                      </Button>
                    </>
                  )}
                  {result.item && onViewEquipment && (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Eye size={14} />}
                      onClick={() => {
                        onViewEquipment(result.item);
                        onClose();
                      }}
                    >
                      View Equipment
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="dsg-stack">
                <InlineAlert tone={result.status === "invalid" || result.status === "retired" ? "error" : "warn"}>
                  {result.message}
                </InlineAlert>
                {result.status === "ambiguous" && Array.isArray(result.matches) && (
                  <div className="dsg-stack">
                    {result.matches.map((m, idx) => {
                      const matchedItem = items.find((it) => (it.osUnitId || it.id) === m.assetId);
                      return (
                        <div
                          key={m.assetId || idx}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "6px 8px",
                            borderRadius: 6,
                            border: "1px solid var(--border)",
                          }}
                        >
                          <div>
                            <strong>{m.name}</strong> · <code>{m.sku}</code>
                            {m.serialNumber ? ` · S/N ${m.serialNumber}` : ""}
                          </div>
                          {matchedItem && onViewEquipment && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                onViewEquipment(matchedItem);
                                onClose();
                              }}
                            >
                              Open
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default QrScanModal;
