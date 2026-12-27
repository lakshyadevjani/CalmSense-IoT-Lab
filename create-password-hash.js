const { hashPassword } = require('./security');
if (!process.stdin.isTTY || !process.stdin.setRawMode) throw new Error('Run in an interactive terminal.');
process.stdout.write('New password (at least 12 characters): ');
process.stdin.setRawMode(true);
process.stdin.resume();
let input = '';
process.stdin.on('data', data => {
  for (const ch of data.toString()) {
    if (ch === '\u0003') { process.stdin.setRawMode(false); process.exit(1); }
    if (ch === '\r' || ch === '\n') {
      process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n');
      if (input.length < 12 || Buffer.byteLength(input) > 256) { console.error('Password must be 12–256 bytes.'); process.exit(1); }
      console.log(hashPassword(input)); process.exit(0);
    }
    if (ch === '\x7f' || ch === '\b') input = input.slice(0,-1);
    else if (input.length < 256) input += ch;
  }
});
