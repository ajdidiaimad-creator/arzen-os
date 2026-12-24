// ADR-099: trace the ARZEN word of the official logo into a vector path (used for the 3D letters in the hero)
import potrace from 'potrace';
import { writeFileSync } from 'node:fs';
const [src, out] = process.argv.slice(2);
potrace.trace(src, { turdSize: 60, optTolerance: 1.2, alphaMax: 1.0, threshold: 128 }, (err, svg) => { if (err) throw err; writeFileSync(out, svg); console.log('ok', svg.length); });
