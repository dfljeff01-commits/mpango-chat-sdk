// Validate all inputs before launching the unchanged shared runner.
import {fileURLToPath} from 'node:url';
import {verifyV18} from './package-check.mjs';
await verifyV18(fileURLToPath(new URL('../../',import.meta.url)),process.env,{full:true});
await import('../v3/verify.mjs');
