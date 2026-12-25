/**
 * Hand-drawn faces, stored as left halves and mirrored.
 * d, m, l: dark, mid and light of the realm's ramp. e: eye, lit with the realm's charge.
 */
const ZEUS = `
..............
.......ddddddd
.....ddmmmmmmm
....dmmmllmmmm
...dmmllllmmlm
...dmlldddmmll
..dmmldllldddd
..dmldllllllll
..dmmdlddddlll
..dmmdllllddll
..dmldlleedlml
..dmmdllllllml
...dmdlllllmml
..dmmdmlllllml
..dmlmdmllmmmm
..dmmmmmdddddm
..dmlmmllmmddd
...dmmlmmllmmm
...dmmmlmmmlll
....dmmmlmmmlm
....dmlmmmlmml
.....dmmmlmmml
......dmmmlmml
.......dmmmlmm
........ddmmlm
..........ddmm
............dd`;

const HADES = `
..d...........
.dmd..........
.dmmd.........
.dmlmd........
..dmlmd.......
..dmmlmdddd...
...dmmlmmmmddd
....dmmmmmllmm
.....dmmllllll
.....dmlllllll
....dmllllllll
....dmlldddlll
....dmldeeedll
....dmldeeedll
....dmmldddlld
.....dmllllldd
.....dmmllllld
......dmmlllll
.......dmdldld
.......dmldldl
.......dmdldld
........dmmlll
.........ddmmm
...........ddd`;

const RA = `
.......mm
....mmlll
...mlllll
..mllllll
..mlddlll
.mldeedll
.mlldddld
..mlldldd
..mlldldd
...mlllld
....mmlll
......mmm`;

export interface FacePixel {
  x: number;
  y: number;
  tone: 'd' | 'm' | 'l' | 'e';
}

function unfold(art: string): FacePixel[] {
  const rows = art.trim().split('\n');
  const half = rows[0]!.length;
  return rows.flatMap((row, y) =>
    [...row].flatMap((char, x) => {
      if (char === '.') return [];
      const tone = char as FacePixel['tone'];
      const top = y - Math.floor(rows.length / 2);
      return [
        { x: x - half, y: top, tone },
        { x: half - 1 - x, y: top, tone },
      ];
    }),
  );
}

export const FACES = { storm: unfold(ZEUS), sun: unfold(RA), under: unfold(HADES) };
