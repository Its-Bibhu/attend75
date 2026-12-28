# Attend75 — Smart 75% Attendance Tracker

**Attend75** is a free, modern, mobile-friendly web app (PWA) that helps students track daily subject-wise attendance and stay safely above the **75% attendance requirement**.

No coding experience is needed to launch it — you can host it completely **free** using Google's Firebase (Spark plan) in about 10 minutes.

---

## What Attend75 Does

- **Google Sign-In & Private Cloud Sync:** Everyone signs in with their own Google account. Each student can only see and edit their own attendance.
- **Per-Date & Per-Subject Tracking:** Mark classes as **Present**, **Absent**, or **Cancelled** (cancelled classes don't affect your percentage). Supports **multiple classes of the same subject on one day** (like labs or double lectures).
- **Live 75% Calculator:** Shows your exact percentage and instantly tells you either:
  - *"You can safely miss X classes"* when you're at or above your target, or
  - *"Attend the next X classes in a row"* when you're below it.
- **Custom Targets:** 75% is the default, but you can change it overall or for any individual subject (e.g., 80% for labs).
- **Works on Phone & Laptop (PWA):** Install it directly onto your Android, iPhone, or desktop home screen so it opens like a native app.
- **Calendar, Stats & Exports:** Review past dates, view charts/history, switch between light and dark themes, and export your data to CSV or JSON anytime.
- **Instant Demo Mode:** Want to try it before setting up Firebase? Open the site and click **Try Demo Mode (Local Preview)** — it saves locally in your browser with sample subjects.

---

## Free Setup Guide (No Coding Needed!)

You will use **Firebase** (owned by Google). Its **Spark (free) plan** gives you hosting, Google Sign-In, and a cloud database for free with no credit card required.

### Step 1: Create a Free Firebase Project

1. Go to [https://console.firebase.google.com/](https://console.firebase.google.com/) and sign in with your Google account.
2. Click **Create a project** (or **Add project**).
3. Give it a name (for example, `attend75-app`) and click **Continue**.
4. You can turn **Google Analytics** off (not needed), then click **Create project**.
5. Once it's ready, click **Continue**.

### Step 2: Enable Google Sign-In

1. In the left menu, open **Build → Authentication**.
2. Click **Get started**.
3. Under the **Sign-in method** tab, click **Google**.
4. Toggle **Enable** on.
5. Choose a **Support email** (your Gmail address).
6. Click **Save**.

### Step 3: Create the Firestore Database

1. In the left menu, open **Build → Firestore Database**.
2. Click **Create database**.
3. Choose **Standard edition** and pick the location closest to you (for example, `asia-south1 (Mumbai)` for India), then click **Next**.
4. Select **Start in production mode** and click **Create**.
5. After the database is created, click the **Rules** tab at the top.
6. Open [`firestore.rules`](./firestore.rules) from this repository, copy **everything** inside it, and paste it into the Firebase Rules editor (replacing what's already there).
7. Click **Publish**.

> **Why this matters:** Those security rules make sure every student's attendance data is completely private to their own Google account.

### Step 4: Copy Your Firebase Web Config

1. Click the **gear icon** (top left, next to *Project Overview*) → **Project settings**.
2. Scroll down to **Your apps** and click the web icon **`</>`**.
3. Enter a nickname (e.g., `Attend75 Web`), leave Firebase Hosting unchecked for now, and click **Register app**.
4. You will see a `firebaseConfig` block that looks like this:

   ```js
   const firebaseConfig = {
     apiKey: "AIzaSy...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "your-project.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef..."
   };
   ```

5. Open [`public/js/firebase-config.js`](./public/js/firebase-config.js) in your repo (you can edit it right on GitHub using the pencil icon!) and replace the placeholder values (`YOUR_API_KEY`, etc.) with your real values from Step 4.
6. Save / commit your change.

> **Is it safe to put `firebaseConfig` in `public/js/firebase-config.js`?**
> Yes! Firebase web config keys are **public identifiers** (not secret passwords). Your data is protected by Google Sign-In and `firestore.rules`.

### Step 5: Publish Live on Firebase Hosting

Pick whichever option is easiest for you:

#### Option A: Google Cloud Shell (Easiest — Zero Install on Your PC!)

1. Open [https://shell.cloud.google.com/](https://shell.cloud.google.com/) in your browser (sign in with the same Google account as Firebase).
2. Run these commands one line at a time (replace `YOUR_USERNAME/attend75` with your GitHub repo link, and `YOUR_PROJECT_ID` with your Firebase Project ID from Project Settings):

   ```bash
   git clone https://github.com/YOUR_USERNAME/attend75.git
   cd attend75
   npx firebase-tools login --no-localhost
   npx firebase-tools use --add YOUR_PROJECT_ID
   npx firebase-tools deploy
   ```

   *(During `login`, click the link shown, sign in with Google, and paste the verification code back into Cloud Shell.)*

3. When it finishes, Cloud Shell prints your live URL:
   **`https://YOUR_PROJECT_ID.web.app`** — share that link with your friends!

#### Option B: From Your Own Computer (Firebase CLI / GitHub Actions)

If you have Node.js installed on your computer:

1. Install the Firebase CLI: `npm install -g firebase-tools`
2. Inside the project folder, run:
   ```bash
   firebase login
   firebase use --add YOUR_PROJECT_ID
   firebase deploy
   ```
3. **Optional auto-deploy with GitHub Actions:** Run `firebase init hosting:github` once in the project folder. After that, every time you push a change to GitHub's `main` branch, your live site updates automatically.

### Step 6: Verify Authorized Domains (Just in Case)

Firebase automatically allows `YOUR_PROJECT_ID.web.app` and `YOUR_PROJECT_ID.firebaseapp.com`.
If you ever see a *"domain not authorized"* error when signing in:

1. Go to **Firebase Console → Authentication → Settings → Authorized domains**.
2. Click **Add domain** and add your site's hostname (without `https://`).

---

## Optional: GitHub Pages as a Free Backup Host

If you also want a backup URL on GitHub Pages (`https://YOUR_USERNAME.github.io/attend75/`):

1. Because Attend75's website files live inside the `public/` folder, go to your GitHub repo → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions** and use the *Static HTML* workflow, changing the upload path from `.` to `./public` (or copy the contents of `public/` to a separate `gh-pages` branch).
3. In **Firebase Console → Authentication → Settings → Authorized domains**, add `YOUR_USERNAME.github.io`.

> **Tip:** Firebase Hosting (`*.web.app`) is recommended as your main link because it works out of the box with root-relative paths (`/css/styles.css`, `/sw.js`, `/manifest.json`) and clean URLs. If you host on a GitHub Pages subfolder (`/attend75/`), a custom domain or Firebase Hosting is much smoother.

---

## How to Install on Your Phone (or Laptop)

Once your live link is open:

- **Android (Chrome):**
  1. Open your Attend75 URL in Chrome.
  2. Tap the **three dots menu (⋮)** in the top-right corner.
  3. Tap **Install app** or **Add to Home screen**.
  4. Confirm — Attend75 will appear on your home screen like a regular app!

- **iPhone / iPad (Safari):**
  1. Open your Attend75 URL in **Safari** (must be Safari on iOS).
  2. Tap the **Share** button (square with an arrow pointing up).
  3. Scroll down and tap **Add to Home Screen**.
  4. Tap **Add** in the top-right corner.

- **Laptop (Chrome / Edge):**
  1. Open your Attend75 URL.
  2. Click the **Install icon** on the right side of the address bar (looks like a tiny monitor/arrow).
  3. Click **Install** to launch Attend75 in its own app window.

---

## Project Structure

```text
attend75/
├── public/
│   ├── index.html            # Main app page
│   ├── manifest.json         # PWA install metadata
│   ├── sw.js                 # Service worker (offline shell caching)
│   ├── icon.svg              # App icon
│   ├── css/
│   │   └── styles.css        # Light & dark responsive design
│   └── js/
│       ├── firebase-config.js # Paste your Firebase web config here
│       ├── calc.js           # 75% criteria math & date helpers
│       ├── store.js          # Firebase Firestore + Local Demo Mode storage
│       ├── ui.js             # Safe rendering, toasts, rings & exports
│       └── app.js            # Main UI & navigation controller
├── firebase.json             # Firebase Hosting & Firestore settings
├── firestore.rules           # Security rules (keeps each user's data private)
├── firestore.indexes.json    # Firestore index config
├── .gitignore
└── README.md
```

---

## Troubleshooting

- **"Firebase not connected yet" banner appears:** You haven't replaced the placeholder values in `public/js/firebase-config.js` yet. Follow Step 4 above and redeploy.
- **Google Sign-In popup blocked:** Allow pop-ups for your site in the browser settings, then try again.
- **Old version still showing after an update:** Hard-refresh the page (`Ctrl+Shift+R` / `Cmd+Shift+R`) or close and reopen the installed app. `firebase.json` already disables caching on `index.html`, `sw.js`, and `firebase-config.js` so updates reach everyone quickly.
- **Need to update `firestore.rules` later:** Either paste the updated rules in the Firebase Console → Firestore Database → Rules tab and click **Publish**, or run `firebase deploy --only firestore:rules`.
