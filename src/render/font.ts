import type { Material, Surface } from './surface';

/** 5x7 capitals. Each character of a glyph is one row, base 32. */
const GLYPHS: Record<string, string> = {
  A: 'EHHVHHH', B: 'UHHUHHU', C: 'EHGGGHE', D: 'UHHHHHU', E: 'VGGUGGV', F: 'VGGUGGG', G: 'EHGNHHF', H: 'HHHVHHH', I: 'E44444E',
  J: '72222IC', K: 'HIKOKIH', L: 'GGGGGGV', M: 'HRLLHHH', N: 'HPLJHHH', O: 'EHHHHHE', P: 'UHHUGGG', Q: 'EHHHLID', R: 'UHHUKIH',
  S: 'FGGE11U', T: 'V444444', U: 'HHHHHHE', V: 'HHHHHA4', W: 'HHHLLLA', X: 'HHA4AHH', Y: 'HHA4444', Z: 'V1248GV',
  0: 'EHJLPHE', 1: '4C4444E', 2: 'EH1248V', 3: 'V2421HE', 4: '26AIV22', 5: 'VGU11HE', 6: '68GUHHE', 7: 'V124888', 8: 'EHHEHHE', 9: 'EHHF12C',
  '.': '00000CC', ',': '00000C8', '!': '4444404', '+': '044V440', '-': '000V000', ':': '0CC0CC0', x: '00HA4AH', "'": '4480000', '/': '01248G0', '?': 'EH12404',
};

const NARROW = new Set([',', '.', ':', "'"]);
const advance = (char: string): number => (NARROW.has(char) ? 3 : 6);

export const textWidth = (text: string, scale = 1): number => ([...text].reduce((sum, c) => sum + advance(c), 0) - 1) * scale;

export interface TextStyle {
  scale: number;
  material: Material;
  /** Colour per glyph row, 0 to 6. */
  color: (row: number) => number;
  outline?: number;
  /** Vertical offset per character, for waves. */
  lift?: (index: number) => number;
}

function eachPixel(text: string, x: number, y: number, style: TextStyle, visit: (px: number, py: number, row: number) => void): void {
  let cursor = Math.round(x);
  [...text].forEach((char, index) => {
    const rows = GLYPHS[char];
    const top = Math.round(y + (style.lift?.(index) ?? 0));
    const shift = NARROW.has(char) ? 1 : 0;
    for (let row = 0; rows && row < 7; row++) {
      const bits = parseInt(rows[row]!, 32) << shift;
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) visit(cursor + col * style.scale, top + row * style.scale, row);
      }
    }
    cursor += advance(char) * style.scale;
  });
}

export function drawText(surface: Surface, text: string, x: number, y: number, style: TextStyle): void {
  const { scale, outline, material } = style;
  if (outline !== undefined) {
    const dark: Material = { h: material.h, em: 0 };
    eachPixel(text, x, y, style, (px, py) => surface.rect(px - 1, py - 1, scale + 2, scale + 2, outline, dark));
  }
  eachPixel(text, x, y, style, (px, py, row) => surface.rect(px, py, scale, scale, style.color(row), material));
}

export function drawCentered(surface: Surface, text: string, cx: number, y: number, style: TextStyle): void {
  drawText(surface, text, cx - textWidth(text, style.scale) / 2, y, style);
}
