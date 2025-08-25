# Health Habit Calendar (Beginner Friendly)

This is your app. You can deploy it to Netlify using only the GitHub and Netlify websites (no command line needed).

## 1) Download this project
If you got this as a ZIP, unzip it. You should see folders like `src/` and files like `package.json`, `index.html`, `netlify.toml`.

## 2) Upload to GitHub (using just the website)
1. Go to https://github.com and log in.
2. Click **+** (top right) → **New repository**.
3. Name it: `health-habits` → click **Create repository**.
4. On the new repo page, click **"uploading an existing file"**.
5. Drag-and-drop **all files and folders** from your unzipped project into GitHub’s upload page (include the `src` folder).
6. Scroll down → **Commit changes**.

## 3) Connect Netlify to your GitHub repo
1. Go to https://app.netlify.com and log in.
2. **Add new site** → **Import an existing project** → choose **GitHub** and authorize if asked.
3. Pick your `health-habits` repository.
4. Build settings (Netlify will show a form):
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
5. Click **Deploy site**.

Netlify will install everything and build your site. When it finishes, you’ll get a public URL like `https://something.netlify.app`.

## 4) Use it on your phone like an app
- Open your Netlify URL on your phone.
- **Android/Chrome**: open menu (⋮) → **Add to Home screen** (or **Install app**).
- **iPhone/Safari**: Share icon → **Add to Home Screen**.

## How to manage exercises each month
- Open the site → **Manage exercises** → add the names for this month (e.g., Push-ups, Plank, Yoga).
- Next month, click **Copy last month** and edit.
- Tap a day → tick exercises, log weight, blood sugar, and steps.
- Use **Export** to save your data to a file; **Import** to restore.
