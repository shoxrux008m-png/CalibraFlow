export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export function validPdf(size: number, mime: string, header: Uint8Array): boolean {
  return size >= 5 && size <= MAX_PDF_BYTES && mime === 'application/pdf' &&
    header.length >= 5 && [37,80,68,70,45].every((byte,index) => header[index] === byte);
}
