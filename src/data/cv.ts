import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Where the CV is published. The owner adds the file; until then no link shows. */
export const cvPath = '/cv/miguel-alvarez-cv.pdf';

/** Checked at build time, so a missing file never becomes a broken link. */
export const hasCv = existsSync(join(process.cwd(), 'public', cvPath));
