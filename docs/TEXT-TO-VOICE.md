# Text to voice

Manual text, transcript text, alternate views and reviewed replies can be synthesized. On a Windows localhost server, Find installed voices enumerates enabled System.Speech desktop voices. The language comes from each installed voice. Plain text and integer rate from −5 through 5 are validated. The script is fixed and receives JSON via stdin. It has a 30-second timeout and a bounded output. No SSML, voice cloning or outbound delivery is used.

The browser decodes the generated WAV and plots sample peaks. Listen to the end to enable WAV and Ogg/Opus downloads. The latter uses local FFmpeg at 32 kbps. Changing the input invalidates the preview. Split messages longer than 1,200 characters. Verify multilingual names, numbers, prices, dates and pronunciation manually. Voice availability depends on the Windows desktop speech registry. No style synthesis, project audio persistence or automatic WhatsApp delivery is supplied.
