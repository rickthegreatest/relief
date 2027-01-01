/** Your keys stay in this browser. Only the pages of the extension can read them, never a website, and a key only goes to the host it is for. */
const all = async () => (await chrome.storage.local.get('keys')).keys ?? {};
export const keyFor = async host => { const k = await all(); return Object.hasOwn(k, host) ? k[host] : ''; };
export const hosts = async () => Object.keys(await all());
export async function setKey(host, key) { const k = await all(); if (key) k[host] = key; else delete k[host]; await chrome.storage.local.set({ keys: k }); }
