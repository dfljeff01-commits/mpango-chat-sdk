import {embed} from './apps.mjs';
const settings=embed(process.argv[2]);
console.log(settings.html);
console.log(settings.react);
