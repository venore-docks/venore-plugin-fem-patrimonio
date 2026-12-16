"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, ImageUp, X } from "lucide-react";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { labelHref } from "../../shared/links";
import { LEGACY_TAG_MAX, normalizeLabelCode } from "../../shared/rules/labels";
import { readQrPayload } from "../../shared/rules/qr-payload";
import { Field } from "./fields";
import { decodeQrFile, getQrDecoder } from "./qr-decode";

// Ler a etiqueta: pela câmera (QR) ou digitando o código. Os dois levam ao mesmo endereço do QR (/q/<código>), que
// também resolve a etiqueta patrimonial antiga (código só de números, sem QR). A câmera só liga quando a pessoa pede
// e desliga ao ler, ao fechar, ao sair da tela ou quando a aba fica escondida.

/** Intervalo entre tentativas de leitura do vídeo: o bastante para ser imediato sem pesar no celular. */
const SCAN_EVERY_MS = 180;

const noSubscription = () => () => {};

type CameraState = { kind: "off" } | { kind: "starting" } | { kind: "on" } | { kind: "error"; message: string };

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Sem permissão para usar a câmera. Libere a câmera para este site nas configurações do navegador, ou digite o código.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Nenhuma câmera encontrada neste aparelho. Digite o código ou envie uma foto da etiqueta.";
  if (name === "NotReadableError") return "A câmera está em uso por outro aplicativo. Feche-o e tente de novo.";
  return "Não foi possível ligar a câmera. Digite o código ou envie uma foto da etiqueta.";
}

export function ReadLabelForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState<CameraState>({ kind: "off" });
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  // O botão só aparece onde há câmera para pedir (navegador com mediaDevices, em HTTPS). No servidor, não.
  const hasCamera = useSyncExternalStore(
    noSubscription,
    () => Boolean(navigator.mediaDevices?.getUserMedia),
    () => false,
  );

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Desliga ao sair da tela e quando a aba some (trocar de app no celular).
  useEffect(() => {
    function onHide() {
      if (document.visibilityState === "hidden" && streamRef.current) {
        stopCamera();
        setCamera({ kind: "off" });
      }
    }
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stopCamera();
    };
  }, [stopCamera]);

  /** Trata o texto lido de um QR. Devolve true se era uma etiqueta (e já navegou). */
  const handleReading = useCallback(
    (text: string): boolean => {
      const reading = readQrPayload(text);
      if (reading.kind === "invalid") {
        setNotice(reading.message);
        return false;
      }
      stopCamera();
      setCamera({ kind: "off" });
      router.push(labelHref(reading.code));
      return true;
    },
    [router, stopCamera],
  );

  function fallBackToTyping(message: string) {
    stopCamera();
    setCamera({ kind: "error", message });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function startCamera() {
    setNotice(null);
    setCamera({ kind: "starting" });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    } catch (cause) {
      fallBackToTyping(cameraErrorMessage(cause));
      return;
    }
    streamRef.current = stream;
    const video = videoRef.current;
    if (!video) {
      stopCamera();
      return;
    }
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      // Alguns navegadores recusam play() sem gesto; o atributo autoPlay cuida disso.
    }
    setCamera({ kind: "on" });
    const decode = await getQrDecoder();

    const tick = async () => {
      if (streamRef.current !== stream) return;
      if (video.readyState >= 2 && video.videoWidth > 0) {
        try {
          const text = await decode(video, video.videoWidth, video.videoHeight);
          if (text && handleReading(text)) return;
        } catch {
          // Quadro ruim: tenta no próximo.
        }
      }
      if (streamRef.current === stream) timerRef.current = window.setTimeout(tick, SCAN_EVERY_MS);
    };
    void tick();
  }

  function closeCamera() {
    stopCamera();
    setCamera({ kind: "off" });
    setNotice(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function readPhoto(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    try {
      const text = await decodeQrFile(file);
      if (!text) {
        setNotice("Não achei um QR nesta foto. Tente de novo, mais perto e com luz, ou digite o código.");
        return;
      }
      handleReading(text);
    } catch {
      setNotice("Não foi possível ler esta foto. Digite o código da etiqueta.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function open(event: React.FormEvent) {
    event.preventDefault();
    // Primeiro o QR colado (endereço) ou o código da etiqueta; senão, a etiqueta patrimonial antiga (só o código).
    const reading = readQrPayload(code);
    if (reading.kind === "label") {
      router.push(labelHref(reading.code));
      return;
    }
    const normalized = normalizeLabelCode(code);
    if (!normalized) {
      setError("Digite o código da etiqueta.");
      return;
    }
    if (normalized.length > LEGACY_TAG_MAX || /[^A-Z0-9]/.test(normalized)) {
      setError(reading.message);
      return;
    }
    router.push(labelHref(normalized));
  }

  const cameraOpen = camera.kind === "starting" || camera.kind === "on";

  return (
    <div className="space-y-5">
      {hasCamera && (
        <div className="space-y-3">
          {/* Um só <video>, sempre montado: o fluxo de ligar a câmera tem onde mostrar a imagem desde o primeiro quadro. */}
          <div className={cameraOpen ? "space-y-2" : "hidden"}>
            <div className="relative overflow-hidden rounded-lg border bg-muted">
              <video ref={videoRef} className="aspect-square w-full object-cover" playsInline muted autoPlay aria-label="Imagem da câmera" />
              <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-lg border-2 border-background/80" />
              <Button type="button" variant="outline" size="sm" className="absolute end-2 top-2" onClick={closeCamera}>
                <X className="size-4" />
                Fechar
              </Button>
            </div>
            <p role="status" className="text-sm text-muted-foreground">
              {camera.kind === "starting" ? "Ligando a câmera…" : (notice ?? "Aponte para o QR da etiqueta. A ficha abre sozinha.")}
            </p>
          </div>
          {!cameraOpen && (
            <Button type="button" className="w-full sm:w-auto" onClick={() => void startCamera()}>
              <Camera className="size-4" />
              Ler com a câmera
            </Button>
          )}
          {camera.kind === "error" && (
            <p role="alert" className="text-sm text-destructive">
              {camera.message}
            </p>
          )}
        </div>
      )}

      <form onSubmit={open} className="space-y-4">
        <Field label="Código da etiqueta" hint="Os 6 caracteres da etiqueta, com ou sem traço (não tem O, I, L, Z, S nem B), ou o número da etiqueta patrimonial antiga.">
          <Input
            ref={inputRef}
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setError(null);
            }}
            placeholder="Ex.: EVC-DP3"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={LEGACY_TAG_MAX + 4}
            aria-invalid={error ? true : undefined}
            className="font-mono tracking-widest uppercase"
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant={hasCamera ? "outline" : "default"}>
            Abrir
            <ArrowRight className="size-4 rtl:rotate-180" />
          </Button>
          {(!hasCamera || camera.kind === "error") && (
            <>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(event) => void readPhoto(event.target.files?.[0])} />
              <Button type="button" variant="ghost" onClick={() => fileRef.current?.click()}>
                <ImageUp className="size-4" />
                Foto da etiqueta
              </Button>
            </>
          )}
        </div>
        {!cameraOpen && notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
      </form>
    </div>
  );
}
