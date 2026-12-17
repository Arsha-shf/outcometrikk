import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const scenariosDir = path.join(__dirname, 'src', 'scenarios');
const outDir = path.join(__dirname, 'dist');

const entryPoints = fs
  .readdirSync(scenariosDir)
  .filter((file) => file.endsWith('.ts'))
  .map((file) => path.join(scenariosDir, file));

if (entryPoints.length === 0) {
  throw new Error(`No k6 scenario entrypoints found in ${scenariosDir}`);
}

/**
 * Domain packages export both React UI components and pure API SDK functions
 * from their public src/index.ts barrels. k6 runs only the SDK functions inside
 * Goja (no DOM/React runtime), so we stub UI-only packages and TSX component
 * files when bundling k6 scenarios while still importing strictly through each
 * module's public barrel.
 */
const k6UiStubPlugin = {
  name: 'k6-ui-stub',
  setup(pluginBuild) {
    const uiExternalPattern =
      /^(react|react-dom|react\/.*|next\/.*|@tanstack\/react-query|@outcometrik\/ui|@outcometrik\/ui\/.*|lucide-react|recharts|zustand|zustand\/.*|clsx|tailwind-merge|class-variance-authority|@radix-ui\/.*)$/;

    pluginBuild.onResolve({ filter: uiExternalPattern }, (args) => ({
      path: args.path,
      namespace: 'k6-ui-stub',
    }));

    pluginBuild.onResolve({ filter: /\.css$/ }, (args) => ({
      path: args.path,
      namespace: 'k6-ui-stub',
    }));

    pluginBuild.onLoad({ filter: /.*/, namespace: 'k6-ui-stub' }, () => ({
      contents:
        'module.exports = new Proxy(function(){}, { get: () => () => null });',
      loader: 'js',
    }));

    // Replace .tsx files imported from domain barrels with empty proxy modules
    // so esbuild never pulls JSX component trees into the Goja k6 bundle.
    pluginBuild.onLoad({ filter: /\.tsx$/ }, (args) => {
      const source = fs.readFileSync(args.path, 'utf8');
      const exportedNames = new Set();
      const exportRegex =
        /export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g;
      for (const match of source.matchAll(exportRegex)) {
        exportedNames.add(match[1]);
      }
      const reexportRegex = /export\s*\{([^}]+)\}/g;
      for (const match of source.matchAll(reexportRegex)) {
        for (const item of match[1].split(',')) {
          const cleaned = item.trim().replace(/^type\s+/, '');
          if (!cleaned) continue;
          const parts = cleaned.split(/\s+as\s+/);
          const name = (parts[1] ?? parts[0]).trim();
          if (name && name !== 'default') exportedNames.add(name);
        }
      }
      const lines = [...exportedNames].map(
        (name) => `export const ${name} = undefined;`,
      );
      lines.push('export default undefined;');
      return {
        contents: lines.join('\n'),
        loader: 'js',
      };
    });
  },
};

fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints,
  outdir: outDir,
  bundle: true,
  format: 'esm',
  target: 'es2020',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  tsconfig: path.join(__dirname, 'tsconfig.json'),
  external: ['k6', 'k6/*'],
  plugins: [k6UiStubPlugin],
  alias: {
    '@outcometrik/api': path.join(repoRoot, 'libs/ui/api/src/index.ts'),
    '@outcometrik/access': path.join(
      repoRoot,
      'libs/ui/modules/access/src/index.ts',
    ),
    '@outcometrik/academic': path.join(
      repoRoot,
      'libs/ui/modules/academic/src/index.ts',
    ),
    '@outcometrik/reports': path.join(
      repoRoot,
      'libs/ui/modules/reports/src/index.ts',
    ),
  },
  logLevel: 'info',
});
