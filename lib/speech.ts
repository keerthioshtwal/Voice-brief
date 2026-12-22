import { spawn } from "node:child_process";
import { z } from "zod";
import { body } from "./body";
const script = `
$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
$v=@($s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { @{name=$_.VoiceInfo.Name;language=$_.VoiceInfo.Culture.Name} })
$x=[Console]::In.ReadToEnd() | ConvertFrom-Json
if($x.list){
$b=[Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $v -Compress))
}else{
if($x.voice -notin $v.name){throw 'Unavailable'}
$s.SelectVoice($x.voice)
$s.Rate=$x.rate
$m=New-Object IO.MemoryStream
$s.SetOutputToWaveStream($m)
$s.Speak([string]$x.text)
$s.SetOutputToNull()
$b=$m.ToArray()
}
[Console]::OpenStandardOutput().Write($b,0,$b.Length)
}finally{$s.Dispose()}
`;
let busy = false;
export async function speak(req: Request) {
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
    const x = z
      .union([
        z.strictObject({ list: z.literal(true) }),
        z.strictObject({
          voice: z.string().max(150),
          rate: z.int().min(-5).max(5),
          text: z.string().trim().min(1).max(1200),
        }),
      ])
      .parse(JSON.parse((await body(req, 10000)).toString()));
    const bytes = await new Promise<Buffer>((resolve, reject) => {
      const p = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-EncodedCommand",
          Buffer.from(script, "utf16le").toString("base64"),
        ],
        {
          windowsHide: true,
          timeout: 30000,
          signal: req.signal,
          env: {
            NODE_ENV: process.env.NODE_ENV,
            SystemRoot: process.env.SystemRoot,
            PATH: process.env.PATH,
            TEMP: process.env.TEMP,
            USERPROFILE: process.env.USERPROFILE,
          },
        },
      );
      const parts: Buffer[] = [];
      let size = 0;
      p.stdout.on("data", (part: Buffer) => {
        size += part.length;
        if (size > 16000000) p.kill();
        else parts.push(part);
      });
      p.stderr.resume();
      p.on("error", reject);
      p.stdin.on("error", reject);
      p.on("close", (code) =>
        code === 0 && size && size <= 16000000
          ? resolve(Buffer.concat(parts))
          : reject(Error()),
      );
      p.stdin.end(JSON.stringify(x));
    });
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "list" in x ? "application/json" : "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 422 });
  } finally {
    busy = false;
  }
}
