type Theme = {
  label: string;
  top: string;
  bottom: string;
  accent: string;
};

const themes: Record<string, Theme> = {
  violet: { label: "MEUS PILLA", top: "#7765ee", bottom: "#493bbd", accent: "#c9c2ff" },
  green: { label: "MEUS PILLA", top: "#25b89a", bottom: "#117b6c", accent: "#a8f4dc" },
  blue: { label: "MEUS PILLA", top: "#4b87e8", bottom: "#3156b5", accent: "#bed8ff" },
  nubank: { label: "NUBANK", top: "#8a05be", bottom: "#4f0575", accent: "#df9bff" },
  inter: { label: "INTER", top: "#ff8a00", bottom: "#d84a00", accent: "#ffe0b3" },
  itau: { label: "ITAU", top: "#ff7b00", bottom: "#181582", accent: "#ffd79a" },
  bradesco: { label: "BRADESCO", top: "#d7194a", bottom: "#720020", accent: "#ffb4c6" },
  santander: { label: "SANTANDER", top: "#ec1c24", bottom: "#9f0010", accent: "#ffc1c4" },
  caixa: { label: "CAIXA", top: "#1268a8", bottom: "#00a7ce", accent: "#b8efff" },
  bb: { label: "BANCO DO BRASIL", top: "#173a82", bottom: "#2557ac", accent: "#f4cf16" },
  c6: { label: "C6 BANK", top: "#121212", bottom: "#454545", accent: "#c9c9c9" },
  picpay: { label: "PICPAY", top: "#15ad67", bottom: "#067845", accent: "#b5ffd6" },
};

const font: Record<string, string[]> = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
};

const width = 720;
const height = 450;

function hex(value: string) {
  return [1, 3, 5].map((index) => Number.parseInt(value.slice(index, index + 2), 16));
}

function mix(left: number[], right: number[], amount: number) {
  return left.map((value, index) => Math.round(value + (right[index] - value) * amount));
}

function setPixel(image: Uint8Array, x: number, y: number, color: number[]) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const offset = y * (width * 3 + 1) + 1 + x * 3;
  image[offset] = color[0];
  image[offset + 1] = color[1];
  image[offset + 2] = color[2];
}

function fillRect(image: Uint8Array, x: number, y: number, rectWidth: number, rectHeight: number, color: number[]) {
  for (let row = y; row < y + rectHeight; row += 1) {
    for (let column = x; column < x + rectWidth; column += 1) setPixel(image, column, row, color);
  }
}

function drawText(image: Uint8Array, value: string, x: number, y: number, scale: number, color: number[]) {
  let cursor = x;
  for (const character of value) {
    const glyph = font[character] ?? font[" "];
    glyph.forEach((row, rowIndex) => {
      [...row].forEach((pixel, columnIndex) => {
        if (pixel === "1") fillRect(image, cursor + columnIndex * scale, y + rowIndex * scale, scale, scale, color);
      });
    });
    cursor += scale * 6;
  }
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array) {
  const typeBytes = new TextEncoder().encode(type);
  const result = new Uint8Array(12 + data.length);
  const view = new DataView(result.buffer);
  view.setUint32(0, data.length);
  result.set(typeBytes, 4);
  result.set(data, 8);
  const checksumData = new Uint8Array(typeBytes.length + data.length);
  checksumData.set(typeBytes);
  checksumData.set(data, typeBytes.length);
  view.setUint32(8 + data.length, crc32(checksumData));
  return result;
}

function concat(parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

async function cardPng(theme: Theme) {
  const top = hex(theme.top);
  const bottom = hex(theme.bottom);
  const accent = hex(theme.accent);
  const image = new Uint8Array(height * (width * 3 + 1));

  for (let y = 0; y < height; y += 1) {
    image[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const diagonal = Math.min(1, (x / width) * 0.34 + (y / height) * 0.78);
      let color = mix(top, bottom, diagonal);
      const glowDistance = Math.hypot(x - width * 0.76, y - height * 0.18);
      if (glowDistance < 230) color = mix(color, accent, (1 - glowDistance / 230) * 0.18);
      const ringDistance = Math.hypot(x - width * 0.93, y - height * 0.88);
      if ([115, 168, 220].some((radius) => Math.abs(ringDistance - radius) < 2.2)) color = mix(color, [255, 255, 255], 0.18);
      setPixel(image, x, y, color);
    }
  }

  const chip = mix(accent, [255, 255, 255], 0.32);
  fillRect(image, 68, 178, 102, 72, chip);
  fillRect(image, 70, 181, 98, 3, mix(chip, [82, 72, 44], 0.28));
  fillRect(image, 70, 213, 98, 3, mix(chip, [82, 72, 44], 0.28));
  fillRect(image, 117, 181, 3, 68, mix(chip, [82, 72, 44], 0.28));
  drawText(image, "MEUS PILLA", 54, 45, 4, [255, 255, 255]);
  const labelScale = theme.label.length > 11 ? 5 : 7;
  drawText(image, theme.label, 54, 326, labelScale, [255, 255, 255]);

  const raw = new Blob([image]).stream().pipeThrough(new CompressionStream("deflate"));
  const compressed = new Uint8Array(await new Response(raw).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return concat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", new Uint8Array()),
  ]);
}

export async function GET(request: Request) {
  const requestedTheme = new URL(request.url).searchParams.get("theme") ?? "violet";
  const selectedTheme = themes[requestedTheme] ?? themes.violet;
  return new Response(await cardPng(selectedTheme), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=604800, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
