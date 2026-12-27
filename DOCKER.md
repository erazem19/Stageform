# Run Stageform on your server

Put `stageform-image.tar` and `compose.yaml` in the same directory. You need Docker Engine, Docker Compose, OpenSSL, and an HTTPS reverse proxy.

Run these commands in that directory:

```sh
docker load -i stageform-image.tar
umask 077
printf 'STAGEFORM_HOST_TOKEN=%s\n' "$(openssl rand -hex 32)" > .env
docker compose up -d
docker compose logs -f stageform
```

Keep the `.env` file private. The token grants organizer access. Do not generate it again when restarting the app.

The app listens on `127.0.0.1:5180` on the Docker host. Point the HTTPS reverse proxy at `http://127.0.0.1:5180`, preserving the public `Host` header and forwarding the original protocol. Allow request bodies of at least 25 MB. If the proxy runs in a container, attach it to the Compose network and forward to `http://stageform:5180`.

Open the public HTTPS address with `/#invite=YOUR_TOKEN` appended. Replace `YOUR_TOKEN` with the value in `.env`. Enter your name to join as organizer, then use the profile button to copy the separate guest invitation link for the event team.

Show data is stored in the Docker volume `stageform-data`. Stop the app before backing up or restoring the complete volume. Restarting or updating the container preserves the volume. This image starts with an empty show. Existing local shows require a separate database transfer.
