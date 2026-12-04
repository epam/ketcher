import { base64ToBytes } from './base64ToBytes';

export function b64toBlob(
  b64Data: string,
  contentType = '',
  sliceSize = 512,
): Blob {
  const bytes = base64ToBytes(b64Data);
  const byteArrays: Array<Uint8Array<ArrayBuffer>> = [];

  for (let offset = 0; offset < bytes.length; offset += sliceSize) {
    byteArrays.push(bytes.subarray(offset, offset + sliceSize));
  }

  const blob: Blob = new Blob(byteArrays, { type: contentType });
  return blob;
}
