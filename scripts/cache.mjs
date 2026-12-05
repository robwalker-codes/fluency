import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map((f) => f.parentPath.replace(/^dist\/?/, "") + "/" + f.name)
  .map((f) => "./" + f.replace(/^\//, ""))
  .sort();
const hash = createHash("sha256");
for (const f of files) {
  hash.update(f);
  hash.update(await readFile("dist/" + f));
}
const version = hash.digest("hex").slice(0, 16);
await writeFile(
  "dist/sw.js",
  `const prefix='fluency:'+self.registration.scope+':',cacheName=prefix+${JSON.stringify(version)};const urls=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(urls))));
self.addEventListener('message',e=>{if(e.data==='activate')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith((async()=>{const c=await caches.open(cacheName);return await c.match(e.request.mode==='navigate'?'./index.html':e.request,{ignoreVary:true})||fetch(e.request)})())});`,
);
console.log("Precached", files.length, "files. Version", version);
