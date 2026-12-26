const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('Christmas post-production adds four seconds to the eight-second clip', t => {
  if (['ffmpeg', 'ffprobe'].some(tool => spawnSync(tool, ['-version']).error)) {
    return t.skip('Requires local FFmpeg and ffprobe');
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'source.mp4');
  const output = path.join(dir, 'finished.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=270x480:r=24:d=8',
    '-f', 'lavfi', '-i', 'anullsrc=d=8', '-c:v', 'libx264', '-c:a', 'aac', input]);
  const script = 'scripts/finish-christmas-reel.sh';
  execFileSync('bash', [script, input, output]);
  const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', output]));
  assert.equal(streams[0].codec_name, 'h264');
  assert.equal(streams[0].nb_frames, '288');
  assert.equal(Number(streams[0].duration), 12);
  assert.equal(streams[1].codec_name, 'aac');
  assert.equal(spawnSync('bash', [script, output, path.join(dir, 'extra.mp4')]).status, 1);
  assert.notEqual(spawnSync('bash', [script, input, output]).status, 0);
});
