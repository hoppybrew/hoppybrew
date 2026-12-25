# Install HoppyBrew

HoppyBrew runs on a computer of yours that stays on while you use it: a PC, a
Raspberry Pi, a NAS or a server. Your phone and other computers open it in the
browser. You need one file and nothing to fill in. It comes with the first
release after 2.17.0.

## 1. Get Docker

Docker is the free program that runs HoppyBrew.

- **Windows or Mac**: install [Docker Desktop](https://www.docker.com/products/docker-desktop/)
  and start it. In its settings, let it start when you sign in to the computer.
- **Raspberry Pi**: a Pi 4 or 5 with the **64-bit** Raspberry Pi OS. In a terminal:

  ```bash
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker $USER
  ```

  Then restart the Pi. An SSD wears less than an SD card.
- **NAS**: install the Docker app of your NAS. On a Synology it is called Container
  Manager.
- **Linux server**: [Docker Engine](https://docs.docker.com/engine/install/) with the
  Compose plugin.

## 2. Start HoppyBrew

Make a folder called `hoppybrew` and download
[compose.yaml](https://github.com/hoppybrew/hoppybrew/releases/latest/download/compose.yaml)
into it. Open a terminal in that folder and type:

```bash
docker compose up -d
```

On a NAS, make a new project in the Docker app instead and give it the file. The first
start downloads HoppyBrew and takes a few minutes.

## 3. Open it

Open <http://localhost:3010> on that computer, or `http://<its address>:3010` from
another one in the house. Choose your name and password, and you are in. Instead you can:

- **restore a backup** from another computer, or
- **look around first** in a made-up brewery. You remove it with one click.

**For your phone**, open HoppyBrew by the computer's address instead of `localhost`.
**Getting started** then shows a square to point the phone's camera at. If the phone
cannot reach it, the computer's firewall is the usual reason: allow port 3010 in your
own network.

## It asks for a code

The welcome page is for you alone. It works without a code only from your home network,
and only in the first hour after HoppyBrew started. Otherwise it asks for a code that
only you can see, on the computer it runs on:

```bash
docker compose logs app
```

Restarting (`docker compose restart app`) starts a new hour. Once you have chosen a name
and password, the page is gone.

## Later

- **Back up** in **Settings → Backup**, and keep the file somewhere else. See
  [Backup and restore](backup.md).
- **Update**: make a backup, replace `compose.yaml` with the
  [new one](https://github.com/hoppybrew/hoppybrew/releases/latest/download/compose.yaml)
  and run `docker compose up -d` again. The [changelog](../CHANGELOG.md) says what is new.
- **Stop** with `docker compose down`. Your data stays. `docker compose down -v` deletes it.
- **Settings**: add a line under `environment:` in `compose.yaml`. They are listed in
  [`.env.example`](../.env.example). To use another port, change `3010` in the file.
- **From outside the house**: use a VPN such as Tailscale or WireGuard, or a
  [reverse proxy with HTTPS](deployment/reverse-proxy.md). Do not open port 3010 in your
  router.

## What the file does

It starts two containers, HoppyBrew and its database. On the first start the database
container makes up the two secrets HoppyBrew needs, and keeps them in the `secrets` volume
on your computer. They are not shown anywhere. The volumes `database` and `files` hold
your data. All three belong together: the database does not open without its secret.

**You already run HoppyBrew** with `docker-compose.example.yml` and a `.env` file? That
goes on working and there is no need to change. To move anyway, make a backup, stop the old
one, start this one in another folder and restore the backup on the welcome page. Your data
in the old volumes is not touched.
