# Running Stageform with Docker

The package builds a Linux x86-64 image using Node 24. It includes the web app and API. It starts with a new, empty show database.

## First start

On the server, unpack the project and run these commands from its directory. Docker Engine and the Docker Compose plugin are required.

```sh
umask 077
printf 'STAGEFORM_HOST_TOKEN=%s\n' "$(openssl rand -hex 32)" > .env
docker compose up -d --build
docker compose logs -f stageform
```

Keep the generated `.env` file private. The container requires an organizer token of at least 32 characters. To build an image for a different server, on an x86-64 machine run `docker compose build`, then `docker save -o stageform-image.tar stageform:latest`. On the destination run `docker load -i stageform-image.tar`, copy `compose.yaml`, create a private `.env` as shown above, and run `docker compose up -d --no-build`.

The app listens on `127.0.0.1:5180` on the Docker host. Configure the existing HTTPS reverse proxy to forward the domain to `http://127.0.0.1:5180`, preserving the public `Host` header and forwarding the original protocol. If the proxy itself runs in a container, attach it to the same Docker network and forward to `http://stageform:5180` instead. Set any proxy request-body limit to at least 25 MB.

Open the public HTTPS address with `/#invite=YOUR_TOKEN` appended, replacing `YOUR_TOKEN` with the value in `.env`. Enter your name to join as organizer. Use the profile button to copy the separate guest invitation link. Share that link with the event team. HTTPS is required for browser features used by the app.

## Storage and backup

The named volume `stageform-data` contains the SQLite database. Regular container restarts and image updates retain it. To back up, stop the app using `docker compose stop`, copy the volume using your server's backup procedure, then run `docker compose start`. Restore the complete volume while the app is stopped. Keep backups private. The package excludes the existing local database; transfer it separately if you want to migrate an existing show.
