// Throws when the input is not valid base64, as atob does
export function base64ToBytes(b64Data: string): Uint8Array<ArrayBuffer> {
  const byteCharacters = globalThis.atob(b64Data);
  // atob yields one char (0-255) per byte
  return Uint8Array.from(byteCharacters, (char) => char.charCodeAt(0));
}
