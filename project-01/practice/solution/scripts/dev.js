const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

console.log('[dev] Building main + preload...');
try {
  execSync('npx tsc -p tsconfig.node.json', { cwd: root, stdio: 'inherit' });
} catch {
  console.error('[dev] TypeScript compilation failed');
  process.exit(1);
}

console.log('[dev] Building renderer...');
try {
  execSync('npx vite build', { cwd: root, stdio: 'inherit' });
} catch {
  console.error('[dev] Vite build failed');
  process.exit(1);
}

/**
 * Some containers ship an Electron chrome-sandbox binary that is not
 * root-owned/setuid, which makes Chromium abort before the app starts.
 * Fall back to --no-sandbox for development when that is the case.
 * Set ELECTRON_NO_SANDBOX=0 to opt out, or =1 to force it.
 */
function shouldDisableSandbox() {
  if (process.env.ELECTRON_NO_SANDBOX === '1') {
    return true;
  }
  if (process.env.ELECTRON_NO_SANDBOX === '0' || process.platform !== 'linux') {
    return false;
  }

  const sandboxPath = path.join(root, 'node_modules', 'electron', 'dist', 'chrome-sandbox');
  try {
    const stat = fs.statSync(sandboxPath);
    return stat.uid !== 0 || (stat.mode & 0o4000) === 0;
  } catch {
    return false;
  }
}

const disableSandbox = shouldDisableSandbox();
if (disableSandbox) {
  console.warn(
    '[dev] chrome-sandbox is not configured for setuid; launching Electron with --no-sandbox.',
  );
}

console.log('[dev] Starting Electron...');
try {
  execSync(`npx electron .${disableSandbox ? ' --no-sandbox' : ''}`, {
    cwd: root,
    stdio: 'inherit',
  });
} catch {
  // Electron exits with code 0 on normal close
}
