$ErrorActionPreference="Stop"
Add-Type -AssemblyName System.Speech
$dir=Join-Path (Get-Location) 'private-eval/synthetic'
[void][IO.Directory]::CreateDirectory($dir)
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
try{
$s.SetOutputToWaveFile((Join-Path $dir 'clean.wav'))
$s.Speak('Make the logo bigger')
}finally{$s.Dispose()}
$ffmpeg=if($env:FFMPEG_PATH){$env:FFMPEG_PATH}else{'node_modules/ffmpeg-static/ffmpeg.exe'}
& $ffmpeg -v error -y -i "$dir/clean.wav" -f lavfi -i "anoisesrc=color=pink:amplitude=0.15:seed=42" -filter_complex "amix=inputs=2:duration=first" "$dir/noisy.wav"
if($LASTEXITCODE){throw "Audio mix failed"}
$manifest=foreach($name in 'clean','noisy'){
$c=Get-Content evaluation/development.jsonl -First 1 -Encoding UTF8 | ConvertFrom-Json
$c.id="synthetic_$name"
$c.tags+= $name
$c.recordings[0] | Add-Member -NotePropertyName audio -NotePropertyValue "$name.wav"
$c | ConvertTo-Json -Depth 8 -Compress
}
[IO.File]::WriteAllLines("$dir/manifest.jsonl",[string[]]$manifest,[Text.UTF8Encoding]::new($false))