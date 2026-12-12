# Magical Mails - deploy, step by step (for a first-timer)

This puts the app online for **testing** (fake test payments). You have AWS, a
Spaceship domain, and AWS S3. Do the steps **in order**. Anything in CAPITALS
like `YOURDOMAIN.com` you replace with your real value.

Three addresses you will end up with:

| Address                   | What it is        |
|---------------------------|-------------------|
| `YOURDOMAIN.com`          | the shop (customers) |
| `admin.YOURDOMAIN.com`    | the staff/admin app  |
| `api.YOURDOMAIN.com`      | the server (API)     |

---

## STEP 1 - Create an AWS S3 bucket (for card images)

1. AWS Console -> **S3** -> **Create bucket**.
2. Name: `magicalmails-prod` (must be globally unique; if taken, add a number).
3. Region: pick one near you, e.g. **ap-south-1 (Mumbai)** for India. **Write
   the region down** - you need it later.
4. **Block all public access: leave ON (checked).** Files are served through the
   API, never public.
5. Create.

### Make an access key for the app
6. AWS Console -> **IAM** -> **Users** -> **Create user**, name `magicalmails-app`.
7. After creating, open the user -> **Security credentials** -> **Create access
   key** -> choose "Application running outside AWS" -> create.
8. **Copy the Access key ID and the Secret access key now** (the secret is shown
   once). You will paste both into the server later.
9. Give the user permission to the bucket: user -> **Add permissions** ->
   **Create inline policy** -> JSON tab -> paste this (change the bucket name if
   you changed it), then save:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject","s3:PutObject","s3:ListBucket","s3:CreateBucket","s3:HeadBucket"],
    "Resource": [
      "arn:aws:s3:::magicalmails-prod",
      "arn:aws:s3:::magicalmails-prod/*"
    ]
  }]
}
```

---

## STEP 2 - Create the server (AWS EC2)

1. AWS Console -> **EC2** -> **Launch instance**.
2. Name: `magicalmails`.
3. Image: **Ubuntu Server 24.04 LTS**.
4. Type: **t3.small** (2 GB RAM is the realistic minimum to build Next.js;
   t2.micro/1 GB often runs out of memory during the build).
5. Key pair: **Create new key pair**, download the `.pem` file, keep it safe -
   it is how you log in.
6. **Network settings -> Edit -> Allow:**
   - SSH (port 22) from "My IP"
   - HTTP (port 80) from Anywhere
   - HTTPS (port 443) from Anywhere
7. Storage: 20 GB.
8. Launch. On the instance page, copy the **Public IPv4 address** - call it
   `SERVER_IP`.

### Log in to the server (from your Windows machine, in PowerShell)
```powershell
ssh -i C:\path\to\your-key.pem ubuntu@SERVER_IP
```
If it complains about key permissions, that is fine on Windows; if it refuses,
right-click the `.pem` -> Properties -> Security and remove inherited
permissions so only you have access. Everything after this runs **on the server**
(your prompt changes to `ubuntu@...`).

---

## STEP 3 - Point your domain at the server (Spaceship DNS)

In Spaceship -> your domain -> **DNS / Advanced DNS**, add four **A records**
(Type A, pointing to `SERVER_IP`):

| Type | Host    | Value       |
|------|---------|-------------|
| A    | `@`     | `SERVER_IP` |
| A    | `www`   | `SERVER_IP` |
| A    | `admin` | `SERVER_IP` |
| A    | `api`   | `SERVER_IP` |

Save. DNS can take a few minutes to a couple of hours. Check from your PC:
```powershell
nslookup api.YOURDOMAIN.com
```
When it shows `SERVER_IP`, continue. **SSL in step 7 will fail if DNS is not
ready yet**, so wait for this.

---

## STEP 4 - Get the code onto the server

On the server:
```bash
sudo apt-get update -y && sudo apt-get install -y git
git clone https://github.com/BeskiJoseph/Magical_Mails.git magicalmails
cd magicalmails
```

---

## STEP 5 - Fill in the settings (the only fiddly part)

Copy the example env files to real ones, then edit them.

```bash
cp apps/api/.env.production.example apps/api/.env
cp apps/storefront/.env.production.example apps/storefront/.env
cp apps/admin/.env.production.example apps/admin/.env
```

First generate two secrets (run each, copy the output):
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"  # for COOKIE_SIGNING_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # for DATA_ENCRYPTION_KEY
```

Edit the API settings:
```bash
nano apps/api/.env
```
Set these (NODE_ENV=production; add your Razorpay Test Mode keys as described in docs/payments-razorpay.md):
- `DATABASE_URL=postgresql://magicalmails:PICK_A_DB_PASSWORD@localhost:5432/magicalmails`
- `STOREFRONT_ORIGIN=https://YOURDOMAIN.com`
- `ADMIN_ORIGIN=https://admin.YOURDOMAIN.com`
- `COOKIE_DOMAIN=.YOURDOMAIN.com`   (keep the leading dot)
- `COOKIE_SIGNING_SECRET=` the 48-byte value you generated
- `DATA_ENCRYPTION_KEY=` the 32-byte value you generated
- `ADMIN_EMAIL=you@YOURDOMAIN.com`
- `ADMIN_PASSWORD=` a strong password you choose
- `TRUST_PROXY=1`
- `S3_ENDPOINT=https://s3.YOUR_REGION.amazonaws.com`  (e.g. ap-south-1)
- `S3_REGION=YOUR_REGION`
- `S3_BUCKET=magicalmails-prod`
- `S3_ACCESS_KEY=` the AWS access key id from step 1
- `S3_SECRET_KEY=` the AWS secret from step 1

Save in nano: `Ctrl+O`, Enter, `Ctrl+X`.

Edit the two frontend files (short):
```bash
nano apps/storefront/.env     # NEXT_PUBLIC_API_URL=https://api.YOURDOMAIN.com
                              # NEXT_PUBLIC_SITE_URL=https://YOURDOMAIN.com
nano apps/admin/.env          # NEXT_PUBLIC_API_URL=https://api.YOURDOMAIN.com
```

> Using AWS RDS instead of a database on this server? Set `DATABASE_URL` to the
> RDS connection string, and before step 6 run: `export SKIP_LOCAL_DB=yes`.

---

## STEP 6 - Run the one-shot setup script

This installs everything, builds the apps, creates the database, seeds your
admin, and starts all three apps:

```bash
bash infrastructure/deploy/setup-server.sh
```

When it finishes you will see three apps "online" in the pm2 list. Then make
them survive a reboot:
```bash
pm2 startup        # it prints ONE command - copy and run that command
pm2 save
```

---

## STEP 7 - Nginx + HTTPS (SSL)

Put the web server in front of the apps:
```bash
sudo cp infrastructure/deploy/nginx-magicalmails.conf /etc/nginx/sites-available/magicalmails
sudo sed -i 's/YOURDOMAIN.com/YOURREALDOMAIN.com/g' /etc/nginx/sites-available/magicalmails
sudo ln -s /etc/nginx/sites-available/magicalmails /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```
(Replace `YOURREALDOMAIN.com` in that sed line with your real domain.)

Now get free SSL certificates for all three subdomains in one command:
```bash
sudo certbot --nginx -d YOURDOMAIN.com -d www.YOURDOMAIN.com -d admin.YOURDOMAIN.com -d api.YOURDOMAIN.com
```
Answer the prompts (email, agree, redirect HTTP->HTTPS: choose yes). certbot
edits the Nginx config and auto-renews.

---

## STEP 8 - Check it works

1. Open `https://api.YOURDOMAIN.com/v1/production-options` - you should see JSON.
2. Open `https://YOURDOMAIN.com` - the shop loads, card types show.
3. Open `https://admin.YOURDOMAIN.com` - sign in with the `ADMIN_EMAIL` /
   `ADMIN_PASSWORD` you set. It will make you change the password and set up
   two-step verification (scan the QR with an authenticator app).
4. In admin: publish a template. Then on the shop, design a card, add to cart,
   and "pay" with the test payment. Confirm the order shows in the print queue.

Done - the app is live for testing.

---

## Everyday commands (on the server)

```bash
pm2 status                 # see the three apps
pm2 logs magicalmails-api  # view API logs
pm2 restart all            # restart after a change
```

### To deploy new code later
```bash
cd ~/magicalmails
git pull
pnpm install --frozen-lockfile
pnpm --filter @magicalmails/api build
pnpm --filter @magicalmails/storefront build
pnpm --filter @magicalmails/admin build
pm2 restart all
```

---

## Important reminders

- **Payments use Razorpay.** Use Test Mode keys until Razorpay has activated your account; Live Mode needs the
  checklist in `docs/payments-razorpay.md`. The built-in fake payment is refused when `NODE_ENV=production`.
- **`COOKIE_DOMAIN` must be set** (`.YOURDOMAIN.com`) or login will not stick
  across the shop/admin/api subdomains.
- **Keep your `.env` files secret** - they hold your AWS keys and admin password.
  They are already git-ignored, so `git pull` will not overwrite them.
