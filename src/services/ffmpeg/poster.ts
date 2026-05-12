import fs from 'node:fs';
import path from 'node:path';
import { runFfmpeg } from './run.js';

export async function extractPoster(
  videoPath: string,
  posterDir: string,
  atSeconds = 0.5,
): Promise<string> {
  if (!fs.existsSync(posterDir)) {
    fs.mkdirSync(posterDir, { recursive: true });
  }
  const base = path.basename(videoPath, path.extname(videoPath));
  const posterPath = path.join(posterDir, `${base}.jpg`);

  if (fs.existsSync(posterPath)) {
    return posterPath;
  }

  const args = [
    '-y',
    '-ss',
    String(atSeconds),
    '-i',
    videoPath,
    '-frames:v',
    '1',
    '-vf',
    'scale=floor(iw/2)*2:floor(ih/2)*2',
    '-q:v',
    '3',
    posterPath,
  ];

  await runFfmpeg(args);
  return posterPath;
}
