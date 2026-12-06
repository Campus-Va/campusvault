# CampusVault — College of Education Learning Hub

A responsive React + Vite starter website for one college community. It includes:
- Student registration and sign-in (Supabase Auth)
- Student uploads shared with signed-in students
- Administrator course-resource and past-question library
- AI note simplification and Level 4 question generation (Vercel serverless API)
- Responsive student and administrator dashboards

The default college name is **Akatsi College of Education**, based on the project brief. Change `VITE_COLLEGE_NAME` if your college is different.

## Important before launch

This is a working starter project, not a fully configured live service. To enable accounts, uploads, and AI, you must connect your own Supabase project and AI API key. Do not publish private keys in frontend code. `OPENAI_API_KEY` must be configured only as a Vercel server-side environment variable.

## 1. Requirements

Install Node.js (LTS) from https://nodejs.org/ and create a free Supabase project at https://supabase.com/.

## 2. Set up Supabase

1. In Supabase, create a new project.
2. Open **SQL Editor** → **New query**.
3. Open `supabase/schema.sql` from this project, copy all its contents, paste into SQL Editor and run it.
4. In Supabase, open **Project Settings → API** (or API Keys).
5. Copy the Project URL and the `anon` / publishable key.
6. In the project folder, duplicate `.env.example` and rename the copy to `.env`.
7. Add your URL and anon key to the matching variables. Do not add the service-role key to the website.

## 3. Run the website on your computer

Open a terminal in the project folder and run:

```bash
npm install
npm run dev
```

Open the local URL Vite prints, usually http://localhost:5173.

## 4. Make yourself the administrator

1. Register your own account through the website.
2. In Supabase, open **SQL Editor** and run this query, replacing the email:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users
  where email = 'YOUR_EMAIL_ADDRESS'
);
```

3. Sign out and sign back in. You should now see **Admin dashboard**.

Do not make ordinary student accounts administrators.

## 5. Enable AI features

The AI features use a server-side Vercel function at `api/study.js`.

1. Create an API key with your chosen OpenAI account.
2. In Vercel, open your project → **Settings → Environment Variables**.
3. Add `OPENAI_API_KEY` with your secret key. Optionally add `OPENAI_MODEL` (default: `gpt-4o-mini`).
4. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_COLLEGE_NAME` as environment variables in Vercel too.
5. Redeploy the project.

Never put the AI key in a `VITE_` variable or in browser code. AI API usage may cost money.

## 6. Deploy to Vercel

Recommended beginner route:
1. Create a GitHub account at https://github.com/.
2. Create a new repository named `campusvault`.
3. Upload the contents of this project folder to the repository (not the ZIP file itself).
4. In https://vercel.com/, choose **Add New → Project**, import the GitHub repository.
5. Framework should be detected as Vite. Build command: `npm run build`; output directory: `dist`.
6. Add the environment variables listed above before deploying.
7. Click Deploy.

## 7. College-only registration note

The starter currently presents a college-specific registration experience, but the college name in a signup form is not a security restriction. Before opening registration publicly, enforce college-only access using one of:
- a verified college email-domain allowlist, if students have official college email addresses; or
- an administrator-approved registration/invitation process.

If using an allowlist, implement the check in a trusted server-side signup flow or Supabase Auth hook; never rely only on a browser-side check. Ask your college IT/admin what email domains are official.

## 8. File and AI limitations in this first build

- Uploads accept PDF, DOC, DOCX, PPT, PPTX and TXT.
- The first AI version accepts pasted text and `.txt` files. PDF and Word uploads are stored in the library, but text extraction from those files is not yet connected. A later enhancement can add secure PDF/DOCX extraction.
- Uploaded student files are visible to authenticated CampusVault users, not anonymous visitors.
- The AI output is a study aid, not an official examination paper. Students should verify it against course materials.
- Add a clear retention policy and remove materials that students do not have permission to share.

## 9. Suggested next improvements

- Restrict registration to verified students of the college.
- Add course/programme/year filters.
- Add approval and reporting tools for student uploads.
- Add direct PDF and Word text extraction.
- Add quiz attempts, scoring and progress tracking.
- Add file previews and pagination for larger libraries.


## Course directory update

The Course directory now follows the uploaded Akatsi College of Education document. It contains the six departments and their listed course groups. The source document notes that course allocation varies by programme, subject specialisation, level and semester.

## Administrator email and password security

The administrator email is **not hard-coded into the website**. Register using your verified email address, then promote that account to administrator using the SQL instruction above. The address previously supplied in the chat appeared as `...@GAMIL.COM`; verify the spelling and use your actual working Gmail address when registering.

A strong password should be created directly in Supabase Auth or a password manager, never inserted into CodePen, HTML, JavaScript, GitHub or this project. Enable email confirmation and multi-factor authentication where available. Keep the OpenAI secret key server-side in Vercel environment variables only.

## CodePen note

CodePen is suitable for editing and previewing the public-facing HTML/CSS/JavaScript, but it is not a secure place to store backend secrets or host privileged server code. For the complete working version, deploy this project to Vercel and connect Supabase. Never put a Supabase service-role key or OpenAI API key in a CodePen panel.


## Existing Supabase project migration

If you have already created the `profiles`, `departments`, `courses`, and `materials` tables and the private `campusvault-files` bucket using the guided setup, run `supabase/campusvault_compatibility_migration.sql` in the Supabase SQL Editor. This adds the `student_uploads` and `library_items` tables expected by this website and creates matching storage policies. Do not run the older `supabase/schema.sql` over the existing project.

The browser app uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put a Supabase secret key or the OpenAI API key in a `VITE_` variable. `OPENAI_API_KEY` is server-side only and belongs in Vercel environment variables.
