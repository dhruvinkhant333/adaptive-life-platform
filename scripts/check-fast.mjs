import { spawn } from 'node:child_process';
import process from 'node:process';

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const checks = [
  { name: 'Lint', args: ['run', 'lint'] },
  { name: 'TypeScript', args: ['run', 'typecheck'] },
  { name: 'Unit tests', args: ['test'] },
];

function runCheck({ name, args }) {
  return new Promise((resolve) => {
    console.log('');
    console.log(`▶ ${name}: npm ${args.join(' ')}`);
    const child = spawn(npmCommand, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: process.env,
    });

    child.once('error', (error) => {
      console.error(`✖ ${name}: could not start — ${error.message}`);
      resolve({ name, success: false });
    });

    child.once('exit', (code, signal) => {
      const success = code === 0;
      console.log('');
      console.log(`${success ? '✔' : '✖'} ${name}: ${success ? 'passed' : `failed (code ${code ?? signal})`}`);
      resolve({ name, success });
    });
  });
}

const results = await Promise.all(checks.map(runCheck));
const failed = results.filter((result) => !result.success);

console.log('');
console.log('Fast verification summary:');
for (const result of results) {
  console.log(`- ${result.success ? 'PASS' : 'FAIL'}: ${result.name}`);
}

if (failed.length > 0) {
  console.error('');
  console.error(`${failed.length} fast check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log('');
  console.log('All fast checks passed. Run the relevant feature browser tests before publishing UI changes.');
}
