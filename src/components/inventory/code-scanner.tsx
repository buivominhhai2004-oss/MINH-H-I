import { useCallback, useEffect, useRef, useState } from "react";
import { CameraOff, Keyboard, Plus, ScanLine, X, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface CodeScanResult {
  code: string;
  format: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onResult: (result: CodeScanResult) => void;
  title?: string;
  description?: string;
  /** Quét liên tục: sau mỗi mã, camera tự mở lại để quét mã kế tiếp. */
  continuous?: boolean;
  /** Nút "+1" cho đúng mã vừa quét, dùng khi cần đếm trùng một mã nhiều lần. */
  onRepeatLast?: () => void;
  scannedCount?: number;
}

type Status = "starting" | "scanning" | "error";

/** Phải đọc trùng mã này số lần liên tiếp mới chấp nhận, tránh đọc nhầm mã vạch. */
const REQUIRED_HITS = 2;
/** Nghỉ một nhịp giữa hai lần quét liên tiếp để người dùng chuyển sang hàng khác. */
const RESUME_DELAY_MS = 600;

function describeCameraError(error: unknown) {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return "Trình duyệt không cho phép dùng camera. Hãy mở ứng dụng bằng địa chỉ https và thử lại.";
  }
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Bạn chưa cho phép dùng camera. Hãy mở cài đặt trình duyệt và cho phép truy cập camera.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Không tìm thấy camera trên thiết bị này. Bạn vẫn có thể gõ mã vào ô bên dưới.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "Camera đang bị ứng dụng khác dùng. Hãy đóng ứng dụng đó rồi bấm Thử lại.";
  }
  return "Không mở được camera. Bấm Thử lại hoặc gõ mã vào ô bên dưới.";
}

export function CodeScanner({
  open, onOpenChange, onResult, title = "Quét mã vạch",
  description = "Đưa mã vạch hoặc mã QR vào trong khung, giữ điện thoại đứng yên.",
  continuous = false, onRepeatLast, scannedCount = 0,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onResultRef = useRef(onResult);
  const controlsRef = useRef<{ stop: () => void; switchTorch?: (onOff: boolean) => Promise<void> } | null>(null);
  const lastCodeRef = useRef<string | null>(null);
  const hitsRef = useRef(0);
  const doneRef = useRef(false);
  const acceptedRef = useRef<string | null>(null);
  const startRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const resumeRef = useRef<number | null>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [errorText, setErrorText] = useState("");
  const [manual, setManual] = useState("");
  const [torchOn, setTorchOn] = useState(false);
  const [canTorch, setCanTorch] = useState(false);
  const [lastAccepted, setLastAccepted] = useState<CodeScanResult | null>(null);

  const clearResume = useCallback(() => {
    if (resumeRef.current !== null) {
      window.clearTimeout(resumeRef.current);
      resumeRef.current = null;
    }
  }, []);

  const accept = useCallback((code: string, format: string) => {
    if (doneRef.current) return;
    const trimmed = code.trim();
    if (!trimmed) return;
    // Khi quét liên tục, bỏ qua đúng mã vừa đếm để không cộng trùng vì điện thoại còn chĩa vào hàng cũ.
    if (continuous && acceptedRef.current === trimmed) return;
    doneRef.current = true;
    acceptedRef.current = trimmed;
    controlsRef.current?.stop();
    controlsRef.current = null;
    setLastAccepted({ code: trimmed, format });
    onResultRef.current({ code: trimmed, format });
    if (continuous) {
      clearResume();
      resumeRef.current = window.setTimeout(() => {
        resumeRef.current = null;
        void startRef.current();
      }, RESUME_DELAY_MS);
    }
  }, [continuous, clearResume]);

  const start = useCallback(async () => {
    doneRef.current = false;
    lastCodeRef.current = null;
    hitsRef.current = 0;
    setStatus((current) => (current === "scanning" ? "scanning" : "starting"));
    setErrorText("");
    setTorchOn(false);
    setCanTorch(false);

    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import("@zxing/browser"),
        import("@zxing/library"),
      ]);

      // Chờ Dialog gắn <video> vào trang rồi mới mở camera.
      const video = await new Promise<HTMLVideoElement | null>((resolve) => {
        const deadline = Date.now() + 1500;
        const poll = () => {
          if (videoRef.current) resolve(videoRef.current);
          else if (Date.now() > deadline) resolve(null);
          else window.setTimeout(poll, 40);
        };
        poll();
      });
      if (!video) throw new DOMException("Thiếu khung hình camera", "NotFoundError");

      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF,
        BarcodeFormat.CODABAR, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.PDF_417,
      ]);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 110,
        delayBetweenScanSuccess: 260,
      });

      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          advanced: [{ focusMode: "continuous" }],
        },
      } as unknown as MediaStreamConstraints;

      const controls = await reader.decodeFromConstraints(constraints, video, (result, _error, loop) => {
        if (doneRef.current) return;
        const text = result?.getText()?.trim();
        if (!text) return;
        if (lastCodeRef.current === text) hitsRef.current += 1;
        else {
          lastCodeRef.current = text;
          hitsRef.current = 1;
        }
        if (hitsRef.current >= REQUIRED_HITS) {
          const raw = result?.getBarcodeFormat();
          const name = raw === undefined ? "" : String(BarcodeFormat[raw] ?? raw);
          loop.stop();
          accept(text, name);
        }
      });

      controlsRef.current = controls;
      setCanTorch(typeof controls.switchTorch === "function");
      setStatus("scanning");
    } catch (error) {
      if (doneRef.current) return;
      controlsRef.current?.stop();
      controlsRef.current = null;
      setErrorText(describeCameraError(error));
      setStatus("error");
    }
  }, [accept]);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    startRef.current = start;
  }, [start]);

  useEffect(() => {
    if (!open) {
      clearResume();
      controlsRef.current?.stop();
      controlsRef.current = null;
      return;
    }
    setManual("");
    setLastAccepted(null);
    acceptedRef.current = null;
    void start();
    return () => {
      clearResume();
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [open, start, clearResume]);

  useEffect(() => clearResume, [clearResume]);

  async function toggleTorch() {
    const controls = controlsRef.current;
    if (!controls?.switchTorch) return;
    const next = !torchOn;
    try {
      await controls.switchTorch(next);
      setTorchOn(next);
    } catch {
      setCanTorch(false);
      setTorchOn(false);
    }
  }

  function submitManual() {
    const code = manual.trim();
    if (!code) return;
    accept(code, "Nhập tay");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanLine className="size-5 text-primary" aria-hidden="true" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-2xl bg-black">
          <video
            ref={videoRef}
            aria-label="Hình ảnh camera đang quét mã"
            playsInline
            muted
            autoPlay
            className={cn("aspect-[4/5] w-full object-cover transition-opacity", status === "scanning" ? "opacity-100" : "opacity-0")}
          />
          {status === "scanning" && (
            <>
              <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-primary/70" />
              <div
                className="pointer-events-none absolute inset-x-8 h-0.5 rounded-full bg-primary shadow-[0_0_12px_2px] shadow-primary/70"
                style={{ animation: "code-scan-sweep 2.4s ease-in-out infinite" }}
              />
            </>
          )}
          {status === "starting" && (
            <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Đang mở camera…</div>
          )}
          {status === "error" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <CameraOff className="mx-auto size-8 text-white/70" aria-hidden="true" />
                <p className="mt-2 text-sm text-white/90">{errorText}</p>
              </div>
            </div>
          )}
        </div>

        {status === "error" && (
          <Button variant="outline" className="h-11 w-full" onClick={() => void start()}>Thử lại camera</Button>
        )}

        {lastAccepted && onRepeatLast && (
          <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">Mã vừa quét: {lastAccepted.code}</p>
              <p className="text-xs text-muted-foreground">{lastAccepted.format || "Không rõ loại mã"}</p>
            </div>
            <Button type="button" size="sm" className="h-9 shrink-0" onClick={onRepeatLast}>
              <Plus />Thêm 1
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canTorch && (
            <Button
              type="button"
              variant={torchOn ? "default" : "outline"}
              className="h-10"
              onClick={() => void toggleTorch()}
              aria-pressed={torchOn}
            >
              <Zap />{torchOn ? "Tắt đèn" : "Bật đèn"}
            </Button>
          )}
          <p className="text-sm text-muted-foreground">
            {scannedCount > 0 ? `Đã quét ${scannedCount} mã trong lần mở này.` : "Chưa quét mã nào."}
          </p>
        </div>

        <div className="space-y-2 border-t pt-3">
          <label htmlFor="manual-code" className="flex items-center gap-1.5 text-sm font-medium">
            <Keyboard className="size-4" aria-hidden="true" />
            Hoặc gõ mã
          </label>
          <div className="flex gap-2">
            <Input
              id="manual-code"
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); submitManual(); } }}
              placeholder="VD: 8938505881234"
              autoComplete="off"
              className="h-11"
            />
            <Button type="button" className="h-11" onClick={submitManual} disabled={!manual.trim()}>Chấp nhận</Button>
          </div>
        </div>

        <Button type="button" variant="ghost" className="h-10 w-full" onClick={() => onOpenChange(false)}>
          <X />Đóng
        </Button>
      </DialogContent>
    </Dialog>
  );
}
