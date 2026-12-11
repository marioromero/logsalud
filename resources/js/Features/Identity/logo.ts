import type { LogoAsset } from "../Shared/identity";

const LOGO_ALLOWED_MIMES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export const LOGO_FORMAT_HINT = "PNG, JPEG o WebP hasta 2 MB. Vista previa local; no se sube ningún archivo.";

export function validateLogoFile(file: { type: string; size: number }): string | null {
  if (!LOGO_ALLOWED_MIMES.includes(file.type)) {
    return "Formato no permitido. Use PNG, JPEG o WebP.";
  }
  if (file.size > LOGO_MAX_BYTES) {
    return "El archivo supera el máximo de 2 MB.";
  }
  return null;
}

export function readLogoAsset(file: File): Promise<LogoAsset> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("No fue posible leer la imagen."));
        return;
      }
      resolve({
        dataUrl: reader.result,
        mime: file.type,
        name: file.name,
        size: file.size,
      });
    };
    reader.onerror = () => reject(new Error("No fue posible leer la imagen."));
    reader.readAsDataURL(file);
  });
}
