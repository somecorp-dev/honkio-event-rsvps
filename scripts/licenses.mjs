/**
 * Prints the licences of everything the app ships, for THIRD_PARTY_LICENSES in
 * the image: most ask for their text to come with every copy. Only what
 * package-lock.json has for production, less what the build leaves out
 * (outputFileTracingExcludes in next.config.ts). Fails on a package that names
 * no licence, or one that isn't on the list: a person has to look at that.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const KNOWN = /^(MIT|MIT-0|ISC|0BSD|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|BlueOak-1\.0\.0|CC-BY-4\.0|Unlicense)$/;
const LEFT_OUT = /(^|\/)node_modules\/(sharp|@img\/[^/]+|@next\/safe-image-optimization[^/]*)$/;

const seen = new Map();
function read(root) {
  const { packages } = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
  for (const [path, entry] of Object.entries(packages)) {
    if (!path.includes('node_modules/') || entry.dev || entry.devOptional || entry.peer || entry.link || LEFT_OUT.test(path)) continue;
    const folder = join(root, path);
    // For another system than this one, such as the compilers of Next.js, which aren't shipped either.
    if (!existsSync(folder)) continue;
    const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    if (pkg.name.startsWith('@next/swc-')) continue;
    const licence = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type;
    if (!licence || !KNOWN.test(licence)) throw new Error(`${pkg.name}@${pkg.version}: look at its licence, "${licence}", and add it to the list if the app may ship it.`);
    const texts = readdirSync(folder).filter((f) => /^(licen[cs]e|copying|notice)(\.|-|$)/i.test(f)).sort().map((f) => readFileSync(join(realpathSync(folder), f), 'utf8').trim());
    seen.set(`${pkg.name}@${pkg.version}`, `${pkg.name} ${pkg.version}\n${licence}\n\n${texts.join('\n\n') || `(The package has no licence file. It names ${licence}.)`}`);
  }
}
read('.');
console.log(`This app contains the packages below, each under its own licence.\n\n${[...seen].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, text]) => text).join(`\n\n${'-'.repeat(72)}\n\n`)}`);
