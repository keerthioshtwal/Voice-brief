# Text to voice

Browser playback uses local device voices by default. Choose **Play voice message** to listen. On Windows localhost, **Use Windows audio export** loads desktop voices automatically. If export fails, the editor returns to browser playback and retains your text.

Desktop export validates plain text and an integer rate from −5 through 5. The fixed script receives JSON via stdin and has a 30-second timeout and bounded output. No SSML, voice cloning or outbound delivery is used.

The browser decodes the generated WAV and plots sample peaks. Listen to the end to enable WAV and Ogg/Opus downloads. The latter uses local FFmpeg at 32 kbps. Changing the input invalidates the preview. Split messages longer than 1,200 characters. Verify multilingual names, numbers, prices, dates and pronunciation manually. Voice availability depends on the Windows desktop speech registry. No style synthesis, project audio persistence or automatic WhatsApp delivery is supplied.
