/** Saves a base64 payload (as the report export actions return it) as a file. */
export function downloadBase64(
  filename: string,
  contentType: string,
  base64: string,
) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const blob = new Blob([bytes], { type: contentType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
