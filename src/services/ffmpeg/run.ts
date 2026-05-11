import { spawn } from 'node:child_process';

export interface RunResult {
  code: number;
  stderr: string;
  stdout: string;
  durationMs: number;
}

export interface RunOptions {
  bin?: string;
  cwd?: string;
  timeoutMs?: number;
  onStderr?: (chunk: string) => void;
}

export function runFfmpeg(args: string[], opts: RunOptions = {}): Promise<RunResult> {
  const bin = opts.bin ?? process.env.FFMPEG_BIN ?? 'ffmpeg';
  const timeoutMs = opts.timeoutMs ?? 30 * 60 * 1000;
  const startedAt = Date.now();

  return new Promise<RunResult>((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd: opts.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let killedByTimeout = false;

    const timeout = setTimeout(() => {
      killedByTimeout = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    }, timeoutMs);

    child.stdout?.on('data', (buf) => {
      stdout += buf.toString('utf8');
    });
    child.stderr?.on('data', (buf) => {
      const chunk = buf.toString('utf8');
      stderr += chunk;
      if (opts.onStderr) {
        try {
          opts.onStderr(chunk);
        } catch {
          // ignore
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timeout);
      const e = err as NodeJS.ErrnoException & { argv?: string[] };
      e.argv = [bin, ...args];
      reject(e);
    });

    child.on('close', (code) => {
      clearTimeout(timeout);
      const durationMs = Date.now() - startedAt;
      if (killedByTimeout) {
        const err = new Error(`ffmpeg timed out after ${timeoutMs}ms`) as Error & {
          code?: string;
          stderr?: string;
          argv?: string[];
        };
        err.code = 'ETIMEDOUT';
        err.stderr = stderr;
        err.argv = [bin, ...args];
        reject(err);
        return;
      }
      if (code !== 0) {
        const err = new Error(`ffmpeg exited with code ${code}`) as Error & {
          code?: string | number;
          stderr?: string;
          argv?: string[];
        };
        err.code = code ?? 1;
        err.stderr = stderr;
        err.argv = [bin, ...args];
        reject(err);
        return;
      }
      resolve({ code: 0, stderr, stdout, durationMs });
    });
  });
}

export function ffprobeDuration(filePath: string): Promise<number> {
  const bin = process.env.FFPROBE_BIN ?? 'ffprobe';
  return new Promise((resolve, reject) => {
    const args = [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ];
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let out = '';
    let err = '';
    child.stdout.on('data', (b) => (out += b.toString('utf8')));
    child.stderr.on('data', (b) => (err += b.toString('utf8')));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        const e = new Error(`ffprobe exited ${code}: ${err}`) as NodeJS.ErrnoException;
        e.code = String(code ?? 1);
        reject(e);
        return;
      }
      const dur = parseFloat(out.trim());
      resolve(Number.isFinite(dur) ? dur : NaN);
    });
  });
}
