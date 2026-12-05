import { readFileSync } from "node:fs";
import {
  parsePatchArchive,
  PATCH_ARCHIVE_MAX_BYTES,
} from "../desktop/guides/patchArchiveFeed.mjs";

const file = process.argv[2];
if (!file || process.argv.length !== 3)
  throw new Error("Provide exactly one archive file");
const raw = readFileSync(file);
if (raw.byteLength > PATCH_ARCHIVE_MAX_BYTES)
  throw new Error("Archive file exceeds byte limit");
const data = parsePatchArchive(
  new TextDecoder("utf-8", { fatal: true }).decode(raw),
);
console.log(
  `Wiki archive b${data.from.build} → b${data.to.build}: ${data.changes.length}/${data.totalChanges} checked rows`,
);
