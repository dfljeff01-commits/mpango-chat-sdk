// Run locally on the CTO machine after reviewing the entire queue. Never run on a worker.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { sign } from 'node:crypto';
const input = readFileSync(new URL('./queue.json', import.meta.url));
JSON.parse(input);
const key = readFileSync(join(homedir(), '.mpango-chat-cto', 'dispatch.pem'));
writeFileSync(new URL('./queue.sig', import.meta.url), sign(null, input, key).toString('base64') + '\n');
