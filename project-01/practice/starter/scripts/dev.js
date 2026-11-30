const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

console.log('[dev] Building main + preload...');
try {
  execFileSync('npx', ['tsc', '-p', 'tsconfig.node.json'], { cwd: root, stdio: 'inherit' });
} catch {
  console.error('[dev] TypeScript compilation failed');
  process.exit(1);
}

console.log('[dev] Building renderer...');
try {
  execFileSync('npx', ['vite', 'build'], { cwd: root, stdio: 'inherit' });
} catch {
  console.error('[dev] Vite build failed');
  process.exit(1);
}

// Chromium needs its SUID sandbox helper to be root-owned and setuid. On many
// Linux dev containers the helper installed by npm is not configured that way,
// so Electron aborts before the app starts. Fall back to --no-sandbox only when
// the helper is unusable, and only for this local development launcher.
function needsNoSandbox() {
  if (process.platform !== 'linux') {
    return false;
  }
  const helper = path.join(root, 'node_modules', 'electron', 'dist', 'chrome-sandbox');
  try {
    const stat = fs.statSync(helper);
    return stat.uid !== 0 || (stat.mode & 0o4000) === 0;
  } catch {
    return true;
  }
}

const electronArgs = ['electron', '.'];
if (needsNoSandbox()) {
  console.warn(
    '[dev] Chrome sandbox helper is not setuid root; launching with --no-sandbox (development only).',
  );
  electronArgs.push('--no-sandbox');
}

console.log('[dev] Starting Electron...');
try {
  execFileSync('npx', electronArgs, { cwd: root, stdio: 'inherit' });
} catch {
  // Electron exits with code 0 on normal close.
}
