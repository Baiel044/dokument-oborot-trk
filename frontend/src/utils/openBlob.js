import { isStandalone } from "../services/install";

const REVOKE_MS = 60_000;

/**
 * Opens a downloaded file in a new tab. An installed app has no tabs, and a file shown in its only window would
 * leave no way back, so there the phone gets the file itself and opens it with its own viewer.
 */
export function openBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  if (isStandalone()) {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName || "document.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
}
