import { test, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { ocr } from "../lib/ocr";
function read(data: Uint8Array<ArrayBuffer>, origin = "http://localhost:3187") {
  return ocr(
    new Request("http://localhost:3187/api/ocr", {
      method: "POST",
      headers: { origin, host: "localhost:3187" },
      body: data,
    }),
  );
}
test("recognition denies remote origins", async () =>
  expect(
    (await read(new Uint8Array(1), "https://example.invalid")).status,
  ).toBe(403));
test.skipIf(process.platform !== "win32")(
  "Windows OCR reads synthetic price frame",
  async () => {
    const data = execFileSync("powershell.exe", [
      "-NoProfile",
      "-Command",
      `Add-Type -AssemblyName System.Drawing
 $b=New-Object Drawing.Bitmap 720,140
 $g=[Drawing.Graphics]::FromImage($b)
 $g.Clear([Drawing.Color]::White)
 $g.DrawString("SALE 599",(New-Object Drawing.Font "Arial",56),[Drawing.Brushes]::Black,15,10)
 $m=New-Object IO.MemoryStream
 $b.Save($m,[Drawing.Imaging.ImageFormat]::Png)
 $m.WriteTo([Console]::OpenStandardOutput())`,
    ]);
    const r = await read(new Uint8Array(data));
    expect(r.status).toBe(200);
    expect((await r.json()).text).toContain("599");
  },
);
