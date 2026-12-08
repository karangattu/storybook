# Bay Stories

Bay Stories is a tablet-friendly reader for people learning English. It has five original, illustrated short stories.

- **The First Coat** follows two stucco workers on a construction job in Redwood City.
- **Saturday by the Bay** follows East Palo Alto neighbors to Cooley Landing.
- **Under the Arches** follows two siblings on a tour of Stanford University.
- **A Table for Four** follows a couple shopping for kitchen furniture at IKEA in East Palo Alto.
- **Wings over the Marsh** follows two friends learning to identify four kinds of birds at the Palo Alto Baylands.

Each story has four pages. Tap a word for its Mexican Spanish and Simplified Chinese meanings and an English pronunciation guide. The sound buttons play English, Mexican Spanish, and Mandarin Chinese. Use **Listen to page** for English narration. The reader remembers where you left off and your text size on that device.

## Read offline on Android

Use the **Bay Stories APK** when a tablet needs to work offline from its first launch. The APK includes all stories, illustrations, fonts, and audio. Transfer the APK to the tablet and open it to install. An internet connection or account is unnecessary.

[Open Bay Stories on GitHub Pages](https://karangattu.github.io/storybook/) to use the PWA instead. Open the site in Android Chrome while online and wait for **Ready to read offline**. Tap **Install app**, or choose **Add to Home screen** from Chrome's menu. The browser stores the stories and audio on the device. If browser data is cleared, open the page online again to restore the offline copy.

## Build and test

Use Node.js 24 or later to run the checks and build the static PWA.

```sh
node --test
node scripts/build-pwa.mjs
npx --yes http-server@14.1.1 dist -a 127.0.0.1 -p 4173 -c-1
```

Open [Bay Stories locally](http://127.0.0.1:4173/). The Pages workflow publishes `dist/` and changes its offline cache version whenever an app file changes.

For the Android build, use JDK 21 and Android SDK Platform 36 with Build Tools 36.1.0. Set `ANDROID_HOME` to the SDK location and run the Gradle wrapper.

```sh
cd android
./gradlew :app:assembleDebug :app:assembleRelease
```

The Android APK workflow uploads a signed test APK and its SHA-256 checksum. Use the release build and a persistent signing key for tablet distribution. Sign future updates with the same key so Android can install them over the existing app and preserve reading preferences.

## Story and audio files

The stories, context-specific translations, and written pronunciation guides live in `app/stories.mjs`. Both editions use the same bundled files. OpenAI’s `gpt-realtime-2.1-mini` generates audio for the first three stories using Marin for US English and Coral with a Mexican Spanish accent prompt, while Gemini’s `gemini-3.1-flash-tts-preview` generates audio for *A Table for Four* using `Sulafat` (US English) and `Aoede` (Mexican Spanish). *Wings over the Marsh* uses Kokoro’s `af_heart` voice for US English and Piper’s `es_MX-claude-high` voice for Mexican Spanish. Playback is entirely local. [OpenAI text-to-speech guide](https://developers.openai.com/api/docs/guides/text-to-speech)

After editing the stories or glossary, regenerate the audio with Node.js, FFmpeg, and `OPENAI_API_KEY` or `GEMINI_API_KEY` set in your environment.

```sh
node scripts/generate-audio.mjs
node scripts/generate-gemini-audio.mjs
node --test
```

To regenerate the Baylands audio, run `uv run scripts/generate-baylands-audio.py` with Node.js and FFmpeg installed. The script downloads the voice models on first use and runs both locally without an API key. [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) · [Piper Mexican Spanish voice](https://huggingface.co/rhasspy/piper-voices/blob/main/es/es_MX/claude/high/MODEL_CARD)

The Simplified Chinese meanings live in `app/chinese.mjs`. To regenerate Mandarin pronunciation audio for all stories, run `uv run scripts/generate-chinese-audio.py`. The script uses Kokoro’s `zf_xiaoyi` voice locally. [Kokoro voices](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)

The original illustrations show the Golden Gate Bridge, stucco work in Redwood City, Cooley Landing, a Stanford campus tour, shopping for a table at IKEA, and birdwatching at the Palo Alto Baylands. The stories draw on local settings and trade vocabulary. [Cooley Landing Park](https://www.openspace.org/what-we-do/projects/cooley-landing) · [Stanford campus guide](https://visit.stanford.edu/explore-campus) · [Portland Cement Association stucco guide](https://www.tsib.org/files/Repair%20of%20PCP%20-%20PCA.pdf) · [Palo Alto Baylands birding guide](https://scvbirdalliance.org/self-guided-birding/palo-alto-baylands-spring)
