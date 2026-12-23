// Compila e cria release/RogueCompanion-<versão>.zip, o arquivo que o botão de atualizar baixa.
// Uso: npm run pack
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { crc32, deflateRawSync } from "node:zlib";

rmSync("dist", { recursive: true, force: true });
execFileSync(process.execPath, ["build.mjs"], { stdio: "inherit" });
const { version } = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
const files = readdirSync("dist", { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => `${e.parentPath}/${e.name}`.replace(/\\/g, "/")).sort();

const parts = [], central = [];
let at = 0;
for (const f of files) {
  const data = readFileSync(f), packed = deflateRawSync(data, { level: 9 }), name = Buffer.from(f.replace(/^dist/, "RogueCompanion"));
  // Campos comuns aos dois cabeçalhos: versão 2.0, nomes em UTF-8, deflate, data fixa (01/01/1980).
  const h = Buffer.alloc(26);
  h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0x21, 8);
  h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(packed.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from("PK\x03\x04"), h, name, packed]);
  const tail = Buffer.alloc(14);
  tail.writeUInt32LE(at, 10);
  central.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00"), h, tail, name]));
  parts.push(local);
  at += local.length;
}
const dir = Buffer.concat(central), end = Buffer.alloc(22);
end.write("PK\x05\x06", "latin1");
end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
mkdirSync("release", { recursive: true });
const out = `release/RogueCompanion-${version}.zip`;
writeFileSync(out, Buffer.concat([...parts, dir, end]));
console.log(out);
