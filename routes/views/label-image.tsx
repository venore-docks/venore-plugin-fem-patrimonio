import { labelImageSrc } from "../../shared/label-image";
import { labelHref } from "../../shared/links";
import { formatLabelCode } from "../../shared/rules/labels";

/** A etiqueta (QR + código) como imagem. `origin` = endereço do portal (shared/origin.ts). */
export function LabelImage({ origin, code, className }: { origin: string; code: string; className?: string }) {
  return (
    // Imagem gerada aqui mesmo (data URL em SVG): não há o que o otimizador de imagens do Next fazer.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={labelImageSrc(origin, labelHref(code), code)} alt={`QR da etiqueta ${formatLabelCode(code)}`} className={className} />
  );
}
