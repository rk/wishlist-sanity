const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    }
    table[index] = value;
  }
  return table;
})();

/** Standard CRC-32 (IEEE / PKZip). */
export function crc32(data: Uint8Array | string): number {
  const bytes = typeof data === "string"
    ? new TextEncoder().encode(data)
    : data;

  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

/** Build a cache-busted filename like `styles.a1b2c3d4.css`. */
export function hashedAssetFilename(
  basename: string,
  extension: string,
  content: Uint8Array | string,
): string {
  const hash = crc32(content).toString(16).padStart(8, "0");
  return `${basename}.${hash}${extension}`;
}
