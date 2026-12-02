'use strict';

const { spawnSync } = require('node:child_process');

const CONTAINER_NAME = 'access-control-redis';
const REDIS_IMAGE = 'redis:7-alpine';

const docker = (args, options = {}) => spawnSync('docker', args, { encoding: 'utf8', stdio: options.capture ? 'pipe' : 'inherit' });

const run = (action) => {
  const probe = docker(['version'], { capture: true });
  if (probe.status !== 0) {
    console.error('Docker is not running. Start Docker Desktop, then try this command again.');
    process.exitCode = 1;
    return;
  }

  if (action === 'status') {
    const result = docker(['inspect', '-f', '{{.State.Status}}', CONTAINER_NAME], { capture: true });
    if (result.status !== 0) {
      process.stdout.write('Redis container: not created');
      return;
    }
    process.stdout.write(`Redis container: ${String(result.stdout).trim()}`);
    const ping = docker(['exec', CONTAINER_NAME, 'redis-cli', 'ping'], { capture: true });
    process.stdout.write(`Redis ping: ${ping.status === 0 ? String(ping.stdout).trim() : 'failed'}`);
    return;
  }

  if (action === 'start') {
    const inspect = docker(['inspect', CONTAINER_NAME], { capture: true });
    if (inspect.status === 0) {
      docker(['start', CONTAINER_NAME]);
    } else {
      docker(['run', '-d', '--name', CONTAINER_NAME, '-p', '6379:6379', '--restart', 'unless-stopped', REDIS_IMAGE]);
    }
    const ping = docker(['exec', CONTAINER_NAME, 'redis-cli', 'ping'], { capture: true });
    if (ping.status === 0 && String(ping.stdout).trim() === 'PONG') {
      process.stdout.write('Redis is running on redis://127.0.0.1:6379');
      return;
    }
    console.error('Redis container was started but did not answer PONG. Run npm run redis:status.');
    process.exitCode = 1;
    return;
  }

  if (action === 'stop') {
    const inspect = docker(['inspect', CONTAINER_NAME], { capture: true });
    if (inspect.status !== 0) {
      process.stdout.write('Redis container: not created');
      return;
    }
    docker(['stop', CONTAINER_NAME]);
    process.stdout.write('Redis container stopped');
    return;
  }

  process.stdout.write('Usage: npm run redis:start | npm run redis:stop | npm run redis:status');
};

run(process.argv[2] ?? 'status');
