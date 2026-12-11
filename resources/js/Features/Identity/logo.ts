import type { LogoAsset } from "../Shared/identity";
import type { FileSelection } from "../../Components/FileField.vue";
import {
  readFileSelection,
  validateFileCandidate,
} from "../../Components/FileField.vue";

export const LOGO_FORMAT_HINT = "PNG, JPEG o WebP hasta 2 MB. Vista previa local; no se sube ningún archivo.";

/**
 * Logo validation is owned by `FileField`; this module only adapts the shared
 * selection contract to the persisted `LogoAsset` shape.
 */
export function validateLogoFile(file: { type: string; size: number }): string | null {
  return validateFileCandidate(file);
}

export function toLogoAsset(selection: FileSelection): LogoAsset {
  return {
    dataUrl: selection.dataUrl,
    mime: selection.mime,
    name: selection.name,
    size: selection.sizeBytes,
  };
}

export function toFileSelection(logo: LogoAsset | null): FileSelection | null {
  if (!logo) {
    return null;
  }
  return {
    name: logo.name,
    mime: logo.mime,
    sizeBytes: logo.size,
    dataUrl: logo.dataUrl,
  };
}

export async function readLogoAsset(file: File): Promise<LogoAsset> {
  return toLogoAsset(await readFileSelection(file));
}
