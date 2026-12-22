import { spawn } from "node:child_process";
import { body } from "./body";
const recognize = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
$method=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' } | Select-Object -First 1
function Wait-Operation($op,[Type]$t) {
 $task=$method.MakeGenericMethod($t).Invoke($null,@($op))
 $task.GetAwaiter().GetResult()
}
$ram=New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
$stream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($ram)
[Console]::OpenStandardInput().CopyTo($stream)
$stream.Flush()
$ram.Seek(0)
$decoder=Wait-Operation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ram)) ([Windows.Graphics.Imaging.BitmapDecoder])
$image=Wait-Operation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$result=Wait-Operation ($engine.RecognizeAsync($image)) ([Windows.Media.Ocr.OcrResult])
[Console]::OutputEncoding=[Text.Encoding]::UTF8
[Console]::Write($result.Text)
`;
let busy = false;
export async function ocr(req: Request) {
  const origin = new URL(req.headers.get("origin") || "https://invalid");
  if (
    process.platform !== "win32" ||
    !["localhost", "127.0.0.1"].includes(origin.hostname) ||
    req.headers.get("host") !== origin.host ||
    process.env.VERCEL
  )
    return new Response(null, { status: 403 });
  if (busy) return new Response(null, { status: 429 });
  busy = true;
  try {
    const png = await body(req, 5000000);
    if (
      png.length < 33 ||
      png.subarray(0, 16).toString("hex") !==
        "89504e470d0a1a0a0000000d49484452" ||
      png.readUInt32BE(16) > 2400 ||
      png.readUInt32BE(20) > 2400
    )
      return new Response(null, { status: 400 });
    const text = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-EncodedCommand",
          Buffer.from(recognize, "utf16le").toString("base64"),
        ],
        {
          windowsHide: true,
          timeout: 20000,
          signal: req.signal,
          env: {
            NODE_ENV: process.env.NODE_ENV,
            PATH: process.env.PATH,
            SystemRoot: process.env.SystemRoot,
            TEMP: process.env.TEMP,
            USERPROFILE: process.env.USERPROFILE,
          },
        },
      );
      let s = "";
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        s += chunk;
        if (s.length > 20000) child.kill();
      });
      child.stderr.resume();
      child.stdin.on("error", reject);
      child.on("error", reject);
      child.on("close", (code) =>
        code === 0 ? resolve(s.trim()) : reject(Error()),
      );
      child.stdin.end(png);
    });
    return Response.json(
      { text },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 422 });
  } finally {
    busy = false;
  }
}
