import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const buildTarget = process.env.BUILD_TARGET === 'ext' ? 'ext' : 'web';

function cleanOutDirPlugin(): Plugin {
  return {
    name: 'fizzbox-clean-outdir',
    buildStart() {
      const outDir = path.resolve(__dirname, buildTarget === 'ext' ? 'dist-ext' : 'dist-web');
      if (fs.existsSync(outDir)) {
        const staleDir = `${outDir}.old-${Date.now()}`;
        fs.renameSync(outDir, staleDir);
        try {
          fs.rmSync(staleDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
        } catch {
          // Best-effort cleanup if Finder holds .DS_Store transiently
        }
      }
    }
  };
}

function copyExtFilesPlugin(): Plugin {
  return {
    name: 'fizzbox-copy-ext-files',
    closeBundle() {
      if (buildTarget !== 'ext') return;
      const outDir = path.resolve(__dirname, 'dist-ext');
      const extDir = path.resolve(__dirname, 'ext');
      fs.mkdirSync(outDir, { recursive: true });
      fs.copyFileSync(path.join(extDir, 'manifest.json'), path.join(outDir, 'manifest.json'));
      fs.copyFileSync(path.join(extDir, 'background.js'), path.join(outDir, 'background.js'));
    }
  };
}

function patchSiglumEnginePlugin(): Plugin {
  const compilerIdPattern = /@siglum[/\\]engine[/\\]src[/\\]compiler\.js$/;
  const bundlesIdPattern = /@siglum[/\\]engine[/\\]src[/\\]bundles\.js$/;
  const fallbackPattern =
    /if\s*\(\s*!workerUrl\s*\)\s*\{[\s\S]*?new URL\(\s*['"]\.\/worker\.js['"]\s*,\s*import\.meta\.url\s*\)[\s\S]*?URL\.createObjectURL\([^)]*\)\s*;?\s*\}/;
  const bundleEncodingPattern =
    /const contentEncoding = response\.headers\.get\('Content-Encoding'\);\s*const format = contentEncoding === 'br' \? 'none' : 'gzip';/;

  return {
    name: 'fizzbox-patch-siglum-engine',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0];
      if (compilerIdPattern.test(cleanId)) {
        if (!fallbackPattern.test(code)) return null;
        return {
          code: code.replace(
            fallbackPattern,
            "if (!workerUrl) { throw new Error('workerUrl is required for offline MV3 CSP compliance'); }"
          ),
          map: null
        };
      }
      if (bundlesIdPattern.test(cleanId)) {
        if (!bundleEncodingPattern.test(code)) return null;
        return {
          code: code.replace(
            bundleEncodingPattern,
            "const contentEncoding = (response.headers.get('Content-Encoding') || '').trim().toLowerCase();\n        const format = (contentEncoding === 'br' || contentEncoding === 'gzip') ? 'none' : 'gzip';"
          ),
          map: null
        };
      }
      return null;
    }
  };
}

// ONNX Runtime Web points at its own .wasm next to the bundle as a fallback. fizzbox. always passes
// explicit paths into engines/ort/ (src/engines/ai.worker.ts), so keep Vite from copying a second,
// 27 MB copy into assets/, where the service worker would make every visitor download it.
function skipOrtWasmAssetPlugin(): Plugin {
  const pattern = /new URL\(\s*(["'])(ort-wasm[^"']*\.wasm)\1\s*,\s*import\.meta\.url\s*\)/g;
  return {
    name: 'fizzbox-skip-ort-wasm-asset',
    enforce: 'pre',
    transform(code, id) {
      if (!/onnxruntime-web/.test(id) || !pattern.test(code)) return null;
      pattern.lastIndex = 0;
      return { code: code.replace(pattern, 'new URL($1engines/ort/$2$1, self.location.href)'), map: null };
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [cleanOutDirPlugin(), patchSiglumEnginePlugin(), skipOrtWasmAssetPlugin(), react(), tailwindcss(), copyExtFilesPlugin()],
  resolve: {
    alias: {
      'blake3-wasm/browser.js': path.resolve(__dirname, 'src/utils/blake3-shim.ts')
    }
  },
  worker: {
    format: 'es',
    plugins: () => [skipOrtWasmAssetPlugin()]
  },
  define: {
    __BUILD_TARGET__: JSON.stringify(buildTarget)
  },
  build: {
    outDir: buildTarget === 'ext' ? 'dist-ext' : 'dist-web',
    emptyOutDir: false,
    target: 'es2022'
  }
});
