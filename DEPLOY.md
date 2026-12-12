# Deploy guide (testing on AWS, test payments)

A single AWS server (Ubuntu), AWS S3 for file storage, Spaceship DNS, SSL via
Let's Encrypt. Payments run in built-in **test** mode (no real money).

Three apps, each on its own subdomain:

| App        | Subdomain                   | Port (internal) |
|------------|-----------------------------|-----------------|
| API        | api.yourdomain.com          | 4000            |
| Storefront | yourdomain.com / www        | 3000            |
| Admin      | admin.yourdomain.com        | 3001            |

Replace `yourdomain.com` everywhere with your real domain.

---

## 1. AWS S3 bucket

1. S3 → Create bucket, e.g. `magicalmails-prod`, in a region near you (e.g.
   `ap-south-1` for India). **Block all public access = ON** (files are served
   through the API, never public).
2. IAM → Users → create a user for the app, programmatic access.
3. Attach a policy limited to this bucket:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": ["s3:GetObject", "s3:PutObject", "s3:ListBucket", "s3:CreateBucket", "s3:HeadBucket"],
       "Resource": [
         "arn:aws:s3:::magicalmails-prod",
         "arn:aws:s3:::magicalmails-prod/*"
       ]
     }]
   }
   ```

4. Save the access key id and secret — they go into the API `.env`
   (`S3_ACCESS_KEY`, `S3_SECRET_KEY`), with `S3_ENDPOINT=https://s3.<region>.amazonaws.com`,
   `S3_REGION=<region>`, `S3_BUCKET=magicalmails-prod`.

> The app creates the bucket on first run if missing, but creating it yourself
> with public access blocked is safer.

---

## 2. DNS (Spaceship)

Point four records at your server's public IP (one A record each, or a wildcard):

```
A   @       <server-ip>
A   www     <server-ip>
A   admin   <server-ip>
A   api     <server-ip>
```

Wait for DNS to resolve (`nslookup api.yourdomain.com`) before requesting SSL.

---

## 3. Server prerequisites (Ubuntu)

```bash
# Node 20 + pnpm
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm i -g pnpm pm2

# Postgres (or use AWS RDS and skip this)
sudo apt-get install -y postgresql
sudo -u postgres psql -c "CREATE USER magicalmails WITH PASSWORD 'strong-password';"
sudo -u postgres psql -c "CREATE DATABASE magicalmails OWNER magicalmails;"

# Nginx + certbot for SSL
sudo apt-get install -y nginx
sudo snap install --classic certbot
```

> Redis is NOT required: sessions live in Postgres and rate limiting is in-memory.

---

## 4. Get the code and configure

```bash
git clone <your-repo> magicalmails && cd magicalmails
pnpm install

# API env
cp apps/api/.env.production.example apps/api/.env
nano apps/api/.env          # fill in DB, S3, secrets, origins, COOKIE_DOMAIN

# Frontend envs (these are read at BUILD time)
cp apps/storefront/.env.production.example apps/storefront/.env
cp apps/admin/.env.production.example apps/admin/.env
nano apps/storefront/.env   # set NEXT_PUBLIC_API_URL + NEXT_PUBLIC_SITE_URL
nano apps/admin/.env        # set NEXT_PUBLIC_API_URL
```

Generate the two secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"  # COOKIE_SIGNING_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # DATA_ENCRYPTION_KEY
```

> Use `NODE_ENV=production`. Payments use Razorpay: put your **Test Mode** keys in the API `.env` for a staging
> deploy (see `docs/payments-razorpay.md`); the old built-in fake payment is refused in production. The
> cross-subdomain cookie fix is driven by `COOKIE_DOMAIN`, so set it to
> `.yourdomain.com` or staff/customer login will not persist across subdomains.

---

## 5. Database schema + seed

```bash
pnpm --filter @magicalmails/api exec prisma migrate deploy   # versioned migrations; never use db push (see docs/payments-razorpay.md for an existing database)
pnpm --filter @magicalmails/api exec prisma generate
pnpm --filter @magicalmails/api exec tsx src/seed.ts   # creates the admin + sample catalogue
```

---

## 6. Build

```bash
pnpm --filter @magicalmails/api build
pnpm --filter @magicalmails/storefront build
pnpm --filter @magicalmails/admin build
```

---

## 7. Run with pm2

```bash
pm2 start "pnpm --filter @magicalmails/api start"        --name magical-mails-api
pm2 start "pnpm --filter @magicalmails/storefront start" --name magical-mails-storefront
pm2 start "pnpm --filter @magicalmails/admin start"      --name magical-mails-admin
pm2 save
pm2 startup    # follow the printed command so apps restart on reboot
```

(Next.js `start` serves on 3000; set `PORT=3001` for the admin process if both
run on the same host — e.g. `PORT=3001 pm2 start ... --name magical-mails-admin`.)

---

## 8. Nginx reverse proxy + SSL

> [!NOTE]
> **EC2 Configuration Path (Unverified until checked on server):**
> The repository template is located at `infrastructure/deploy/nginx-magicalmails.conf`. Standard Ubuntu EC2 deployments often place configurations in `/etc/nginx/sites-available/magicalmails` (symlinked to `/etc/nginx/sites-enabled/`) or in `/etc/nginx/conf.d/`. However, the **exact path, file name, and active server blocks must be verified directly on the EC2 server** (e.g. using `sudo nginx -T | grep -E "server_name|client_max_body_size"`).

Example starter configuration for the API:

```nginx
server {
  server_name api.yourdomain.com;
  client_max_body_size 35M;   # panel image uploads
  location / {
    client_max_body_size 35M;
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
# repeat for yourdomain.com -> 3000 and admin.yourdomain.com -> 3001
```

> **IMPORTANT for HTTPS / Certbot (Check on EC2):**
> When Certbot runs or has run, it creates or updates the `server { listen 443 ssl; server_name api.yourdomain.com; ... }` block.
> Verify that `client_max_body_size 35M;` is present inside that active **`listen 443 ssl;`** block (and its `location /` block), as Nginx defaults to `1M` if omitted from the SSL block. Alternatively, set `client_max_body_size 35M;` in `/etc/nginx/nginx.conf` under `http { ... }` so it applies globally across all HTTP and HTTPS hosts.

Then:

```bash
sudo ln -s /etc/nginx/sites-available/magicalmails /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com -d admin.yourdomain.com -d api.yourdomain.com
```

Certbot adds the HTTPS config and auto-renewal. Because the API sets
`TRUST_PROXY=1`, it reads the real client IP from `X-Forwarded-For`.

---

## 9. Verify

1. `https://api.yourdomain.com/v1/production-options` returns JSON.
2. Storefront loads at `https://yourdomain.com`, card types show.
3. Admin login at `https://admin.yourdomain.com` with `ADMIN_EMAIL` /
   `ADMIN_PASSWORD`; it forces a password change + two-step setup.
4. In admin: publish a template, then as a customer design a card, add to cart,
   and "pay" with the test payment. Confirm the order appears in the print queue
   and the paid download works.

---

## Notes / limits for this testing deploy

- **Payments are fake.** No gateway is connected; checkout uses the built-in
  test payment. Wiring a real provider (Razorpay/Stripe) is separate work.
- **Print-file capture.** The customer editor still composes the print file in
  the browser from the full-size background, so a signed-in user could capture
  it. Fine for testing; closing it needs server-side rendering.
- **One API instance.** Rate limiting is in-memory, so run a single API process
  (as above). Multiple instances would need shared (Redis) limiting.
