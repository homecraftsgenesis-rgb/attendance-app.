# Attendance log

A personal attendance app: log each day, see monthly totals, import and export the Excel attendance sheet. One password, one person's records, stored in Postgres.

## Set up on Vercel (free plan)

1. Push these files to your repo and import it in Vercel. Framework preset: **Other**. No build command.
2. In the project's **Storage** tab, add **Neon** on its free plan. Pick London as the region if offered, and connect it to this project. This adds `DATABASE_URL` for you.
3. In **Settings > Environment Variables**, add `APP_PASSWORD` with at least 12 characters. Don't reuse a password from anywhere else.
4. Redeploy, open the site and sign in. The database tables are created on first use.
5. Click **Import Excel** to load an existing attendance sheet.

Never put the password or `DATABASE_URL` in the code. Changing `APP_PASSWORD` and redeploying signs out every device.
