// Stage the single-thread bindings from the lockfile. No CDN or isolation headers.
import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const dir=new URL("../../public/walk/",import.meta.url);
const files=[
  ["mujoco.js","1568ac2412e411a05a0f769dccefd7dead4bfaf50346bd04d654965a9d4daa14"],
  ["mujoco.wasm","669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a"],
  ["velstand.onnx","ce894d30b3343036d499bfac1102bdaa58d59a21c1b58401ecb70fb6a2f63e0a"]
];
for(const [file,sha] of files){
  const output=new URL(file,dir);
  const fromPackage=file.startsWith("mujoco.");
  const bytes=await readFile(fromPackage?new URL("../../node_modules/@mujoco/mujoco/"+file,import.meta.url):output);
  if(createHash("sha256").update(bytes).digest("hex")!==sha)throw Error("Unexpected DuckWalk dependency: "+file);
  if(fromPackage)await writeFile(output,bytes);
}
