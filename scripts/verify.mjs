import fs from "node:fs";
import { execFileSync } from "node:child_process";
const files = execFileSync(
  "git",
  ["ls-files", "-co", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const suspect = files.filter(
  (file) =>
    /\.(wav|flac|opus|ogg|mp3|m4a|mp4|webm|pem|key)$/i.test(file) ||
    /AIza[\w-]{35}|sb_secret_[\w-]{20,}|gh[pousr]_[a-zA-Z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[a-zA-Z0-9_-]{30,}/.test(
      fs.readFileSync(file, "utf8"),
    ),
);
if (suspect.length) {
  console.error(suspect);
  process.exitCode = 1;
}
console.log("Files reviewed", files.length, "pattern matches", suspect.length);
