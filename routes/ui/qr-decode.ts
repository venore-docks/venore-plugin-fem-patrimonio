"use client";

// Ler o texto de um QR numa imagem (quadro do vídeo ou foto). Usa o leitor do próprio navegador (BarcodeDetector,
// presente no Chrome do Android) e, sem ele (Safari do iPhone, Firefox), a biblioteca jsQR, carregada só quando
// precisa. Só no navegador.

type Source = HTMLVideoElement | HTMLImageElement | ImageBitmap;

type NativeDetector = { detect: (source: Source) => Promise<{ rawValue: string }[]> };
type NativeDetectorClass = {
  new (options: { formats: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

export type QrDecoder = (source: Source, width: number, height: number) => Promise<string | null>;

let decoderPromise: Promise<QrDecoder> | null = null;

async function nativeDecoder(): Promise<QrDecoder | null> {
  const Detector = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (!Detector) return null;
  try {
    const formats = (await Detector.getSupportedFormats?.()) ?? ["qr_code"];
    if (!formats.includes("qr_code")) return null;
    const detector = new Detector({ formats: ["qr_code"] });
    return async (source) => {
      const found = await detector.detect(source);
      return found[0]?.rawValue ?? null;
    };
  } catch {
    return null;
  }
}

async function libraryDecoder(): Promise<QrDecoder> {
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (source, width, height) => {
    if (!context || !width || !height) return null;
    // Reduz quadros grandes: o QR continua legível e a leitura fica rápida no celular.
    const scale = Math.min(1, 800 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(image.data, image.width, image.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
  };
}

/** O leitor disponível neste navegador (escolhido uma vez). */
export function getQrDecoder(): Promise<QrDecoder> {
  decoderPromise ??= nativeDecoder().then((native) => native ?? libraryDecoder());
  return decoderPromise;
}

/** Lê o QR de uma foto escolhida ou tirada pelo celular. */
export async function decodeQrFile(file: File): Promise<string | null> {
  const decode = await getQrDecoder();
  const bitmap = await createImageBitmap(file);
  try {
    return await decode(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}
