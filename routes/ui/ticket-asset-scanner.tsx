"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@venore/plugin-sdk/ui";
import { TICKET_ASSET_READ_EVENT } from "../../shared/rules/tickets";
import { getQrDecoder } from "./qr-decode";

// Botão "Ler etiqueta" que o Colabora mostra ao abrir um chamado (vai pelo barrel). Liga a câmera, lê o QR e avisa a
// página com um evento (`TICKET_ASSET_READ_EVENT`, com o texto lido em `detail`): os dois plugins não importam um do
// outro, então é a página do Colabora que escuta e procura o equipamento. A câmera só liga quando a pessoa pede e
// desliga ao ler, ao fechar, ao sair da tela ou quando a aba fica escondida.

const SCAN_EVERY_MS = 180;
const noSubscription = () => () => {};

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Sem permissão para usar a câmera. Libere a câmera para este site ou digite o código.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Nenhuma câmera encontrada neste aparelho. Digite o código.";
  if (name === "NotReadableError") return "A câmera está em uso por outro aplicativo. Feche-o e tente de novo.";
  return "Não foi possível ligar a câmera. Digite o código.";
}

export function TicketAssetScanner() {
  const [state, setState] = useState<"off" | "starting" | "on">("off");
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const hasCamera = useSyncExternalStore(
    noSubscription,
    () => Boolean(navigator.mediaDevices?.getUserMedia),
    () => false,
  );

  const stop = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState("off");
  }, []);

  useEffect(() => {
    function onHide() {
      if (document.visibilityState === "hidden" && streamRef.current) stop();
    }
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [stop]);

  async function start() {
    setError(null);
    setState("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    } catch (cause) {
      setState("off");
      setError(cameraErrorMessage(cause));
      return;
    }
    streamRef.current = stream;
    const video = videoRef.current;
    if (!video) {
      stop();
      return;
    }
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      // Alguns navegadores recusam play() sem gesto; o atributo autoPlay cuida disso.
    }
    setState("on");
    const decode = await getQrDecoder();
    const tick = async () => {
      if (streamRef.current !== stream) return;
      if (video.readyState >= 2 && video.videoWidth > 0) {
        try {
          const text = await decode(video, video.videoWidth, video.videoHeight);
          if (text) {
            stop();
            window.dispatchEvent(new CustomEvent(TICKET_ASSET_READ_EVENT, { detail: text }));
            return;
          }
        } catch {
          // Quadro ruim: tenta no próximo.
        }
      }
      if (streamRef.current === stream) timerRef.current = window.setTimeout(tick, SCAN_EVERY_MS);
    };
    void tick();
  }

  if (!hasCamera) return null;
  const open = state !== "off";
  return (
    <div className="space-y-2">
      {/* Um só <video>, sempre montado: a câmera tem onde mostrar a imagem desde o primeiro quadro. */}
      <div className={open ? "space-y-2" : "hidden"}>
        <div className="relative overflow-hidden rounded-lg border bg-muted">
          <video ref={videoRef} className="aspect-video w-full object-cover" playsInline muted autoPlay aria-label="Imagem da câmera" />
          <Button type="button" variant="outline" size="sm" className="absolute end-2 top-2" onClick={stop}>
            <X className="size-4" />
            Fechar
          </Button>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {state === "starting" ? "Ligando a câmera…" : "Aponte para o QR da etiqueta do equipamento."}
        </p>
      </div>
      {!open && (
        <Button type="button" variant="outline" onClick={() => void start()}>
          <Camera className="size-4" />
          Ler etiqueta com a câmera
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
