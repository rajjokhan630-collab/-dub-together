# DubTogether — free dubbing party game starter

A mobile-friendly web prototype inspired by multiplayer movie-dubbing party games.

## What is included

- Dark, responsive home page and private-room UI
- Room codes and local demo room creation/join flow
- Sample video clips plus direct MP4/WebM URL and local upload options
- Start/end trim controls and preview
- Character role assignment UI
- Browser microphone recording using MediaRecorder
- Local playback of the current user's recording
- Basic combined playback and voting/result UI
- Supabase Realtime Broadcast/Presence connection hooks

## Important: current prototype limitations

This is a starter MVP, not a finished production multiplayer service.

1. **Demo mode:** without Supabase configuration, room state is local to one browser. A room code does not connect different devices.
2. **Cloud multiplayer:** Supabase Realtime is wired for presence and broadcast, but the production flow still needs persistent room/player state and shared recording uploads.
3. **Audio sharing:** browser recordings currently create local object URLs. Other players cannot access those URLs. To share recordings, upload each blob to a private Supabase Storage bucket and broadcast a signed URL.
4. **Mixing:** the prototype plays recordings at the start of the clip. A proper editor needs a per-player timeline and line start offsets.
5. **Online video sources:** only direct video file URLs that allow browser playback are supported here. Arbitrary YouTube, Netflix, or streaming-page URLs cannot be downloaded or trimmed by this app.
6. **Clip library:** the built-in examples are starter demo videos, not a large movie catalogue. A searchable library needs a video provider API and licensing/embedding permission.
7. **Character detection:** role assignment is manual. Automatic speaker/face identification is a separate feature and should not be assumed reliable.

## Run locally.

The microphone API generally requires HTTPS or localhost.

### Simplest
- Open `index.html` in a browser for layout testing.
- For microphone testing, use a local static server, e.g. Python:
  `python -m http.server 8000`
- Visit `http://localhost:8000`.

## Free deployment

### 1. Cloudflare Pages
- Create a GitHub repository and upload the contents of this folder.
- In Cloudflare Dashboard, create a Pages project connected to that repository.
- Framework preset: **None**.
- Build command: leave blank.
- Build output directory: `/` (or `.` depending on dashboard prompt).
- Deploy. The site gets a free `*.pages.dev` address.

### 2. Supabase (for realtime rooms)
- Create a free Supabase project.
- In Project Settings → API, copy the Project URL and anon/publishable key.
- Copy `config.example.js` to `config.js`, fill in those two public values.
- In `index.html`, add this line before `app.js`:
  `<script src="config.js"></script>`
- In Supabase SQL Editor, run `schema.sql`.
- In Supabase Realtime, ensure Broadcast and Presence are enabled.
- Configure Storage buckets `clips` and `dubs` if you add cloud uploads.

Do not add the Supabase `service_role` secret to any browser file. The anon key is designed for frontend use, but must be protected by proper Row Level Security policies.

## Recommended next implementation steps

For a real shared game:
1. Add nickname/guest identity and room membership validation.
2. Save rooms and players in Supabase tables.
3. Upload clip files to `clips` bucket; store the resulting object path.
4. Upload each recording to `dubs/<room>/<round>/<player>.webm`.
5. Generate short-lived signed URLs for all recordings and send them to room members.
6. Store each recording's timeline offset; mix audio with Web Audio API for synchronized playback.
7. Add vote uniqueness checks server-side and reveal results only after voting ends.
8. Add room cleanup, file size/rate limits, moderation and abuse reporting.
9. Integrate a licensed clip catalogue (for example, a provider's official API) instead of scraping video sites.

## Rights and privacy

Only upload clips you own, created yourself, or have permission/licence to use. Respect the terms of any provider you connect. Ask players before recording their voices, and provide a way to delete recordings.


## Supabase connection package

This package includes `config.js` with the project's Supabase URL and browser publishable key, and loads it before `app.js`. The key is a publishable browser key, not a secret/service-role key.

Current integration scope: Supabase Realtime Presence/Broadcast can synchronize room presence and supported game events between devices when the public Realtime channel is available. This is still a prototype: uploaded local video files use browser-only object URLs and cannot be shared with other devices; voice recordings are not uploaded to cloud storage and therefore cannot be heard by other players; durable room/player/recording/vote records and production-grade access controls are not implemented. Do not treat this as a finished public multiplayer game.


## Updated Android-friendly setup (December 2026)

This package uses the existing Cloudflare Worker static assets and the Supabase project configured in `config.js`.

1. In Supabase, open **SQL Editor → New query**.
2. Open the included `schema.sql`, copy its full contents, paste into SQL Editor, and press **Run**. It creates separate `dub_*` tables and a `dub-audio` Storage bucket; it does not overwrite your existing `rooms`, `players`, `recordings`, or `votes` tables.
3. Upload/replace the website files in your existing Cloudflare project with the files in this ZIP. Keep the same Worker/project and domain. Make sure `config.js` is uploaded alongside `index.html`, `style.css`, and `app.js`.
4. Deploy the existing project, then open your existing `workers.dev` URL in two devices/browsers.
5. Create a room on device A and enter the six-character code on device B.
6. For shared scenes, use a direct MP4/WebM URL accessible to both devices. A video selected from one phone is not uploaded by this MVP.
7. Assign roles, record, wait for the upload confirmation, then play and vote.

### Important limitations and security

- `config.js` contains only the Supabase publishable browser key. Never put a secret/service-role key in browser code.
- The included RLS policies intentionally allow anonymous room access for this early prototype. Room codes are not authentication. Anyone who learns a code could potentially read or change room data and public audio. Do not use this for private/confidential recordings or a public launch until proper guest authentication, membership checks, server-side authorization, rate limits, and private signed audio URLs are implemented.
- Audio files are public in this prototype so every room member can play them easily. The database keeps room, player, recording metadata, and vote rows. Realtime presence/broadcast handles live updates.
- Browser recording requires microphone permission and HTTPS. Upload size is limited to 15 MB per recording by the included bucket setup.
- Local video uploads remain device-local; use a direct shared video URL for now.
- Supabase free-plan quotas and Cloudflare limits apply; free hosting is not guaranteed unlimited.
