# Stageform

One shared event for the venue. Use Node.js 24 LTS (built-in SQLite) and npm.
Run these commands from the project directory.

    npm ci
    npm run build
    npm start

Open http://127.0.0.1:5180/ on the same machine. The Node process serves both the app and its API. Keep the terminal open. Serving the dist folder alone leaves the controls disconnected. For development, run npm run dev -- --host 127.0.0.1 --port 5180 --strictPort instead. Run npm test for the automated checks.

## Rehearsal

1. On a local installation without a configured host token, enter your name to open the organizer workspace. Use the event title in the top bar to open the running order, rename the event, add songs, and move or archive them.
2. Select a song. Choose Edit song to reserve it. Another user can still view the song, including the latest saved draft, or edit another song. Done editing waits for saves and releases the reservation. After an abrupt disconnect the lease expires after one minute without a heartbeat or save.
3. Set the lights and performers. Type what happens and when in the note box. Record the first step, then change the setup and note and record the next step. A new step is inserted after the selected one. Update step replaces the selected snapshot. The thumbnails and arrows recall the entire scene. The number 3.2 means song three, step two. Moving songs or steps updates their numbers.
4. Saved means the server has received the draft. Only recorded steps appear in the handoff. If offline, keep the tab open. A local recovery copy is attempted using this browser, display name and song. After a conflict, review which version to keep before replacing anything.
5. Export PDF for the current song or the full running order. Allow time for four renders per step. The app uses a fixed audience camera, plus isolated halogen, LED PAR, and moving-head views. The plan and labeled coordinates show performer positions. Green rows flag fixture changes within a song. Blackout preserves programmed levels. All beam shapes, colors, positions and percentages are visual estimates for a programmer working in MagicQ.

## Invitations and storage

All invited participants can view and edit every song. A display name identifies an editor and is not a verified identity. The organizer can copy the shared invitation from the profile icon. Replacing the link invalidates existing guest sessions, so let editors save first. Organizer privileges are for link management.

The local server listens on loopback. A loopback link works only on that computer. For later shared hosting, use one production Node process behind HTTPS, keep the public Host header, and set STAGEFORM_HOST_TOKEN to a long random secret of at least 32 characters. Sign in at /#invite=YOUR_HOST_TOKEN, then give participants the guest link from the profile menu. Keep the organizer token private. HOST and PORT control the bind address and port. Use the production server for shared hosting.

The event, drafts, editor leases, invitation and session records live in .stageform/show.sqlite by default. STAGEFORM_DATA_DIR overrides the data directory. Keep that directory private, outside dist, on persistent local storage. Stop the server before copying the whole data directory for a backup. A PDF contains recorded steps only. Each song's JSON payload including preview thumbnails is limited to 25 MB.
