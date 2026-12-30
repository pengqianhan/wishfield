import { platform } from '/sdk/platform.js';
window.add = (a, b) => a + b;
const c = new AudioContext();
c.resume();
setTimeout(() => platform.report({ section: 'probe', note: `audio:${c.state}` }), 1500);
