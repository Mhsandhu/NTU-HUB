# NTU Student Hub

A responsive student resource hub built with Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, and Lucide.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production checks and run commands:

```bash
npm run lint
npm run build
npm start
```

To scaffold an equivalent project from scratch:

```bash
npx create-next-app@latest ntu-student-hub --typescript --tailwind --eslint --app --use-npm
cd ntu-student-hub
npm install framer-motion lucide-react
npm run dev
```

## Project structure

```text
app/
  admin/page.tsx
  gpa-calculator/page.tsx
  lost-and-found/page.tsx
  past-papers/page.tsx
  study-plan/page.tsx
  globals.css
  layout.tsx
  manifest.ts
  page.tsx
components/
  admin-study-plan-manager.tsx
  gpa-calculator.tsx
  admin-resource-manager.tsx
  global-search.tsx
  mobile-bottom-nav.tsx
  module-card.tsx
  phase-preview.tsx
  past-papers-vault.tsx
  resource-preview-modal.tsx
  resource-upload-modal.tsx
  search-launcher.tsx
  site-header.tsx
  study-plan-viewer.tsx
data/
  bscs-2023.json
lib/
  grading.ts
  gpa.ts
  supabase.ts
  studyPlans.ts
  use-study-plan-catalog.ts
public/
  icon.svg
supabase/
  schema.sql
types/
  resource.ts
  studyPlan.ts
```

## Features

- Browse the BS Computer Science Batch 2023–27 study plan by semester.
- Search course codes and titles with `Ctrl/Cmd + K`.
- Calculate SGPA, projected CGPA, and target SGPA using grades or marks; entries save in the current browser.
- Convert marks using the displayed 4.00 scale, with A+ / A starting at 85%.
- Use My Semester for course shortcuts, a weekly timetable, and account-synced deadlines with email and phone reminders. Timetables and saved resources are kept in the current browser per signed-in account.
- Estimate the final exam score needed for a target grade using earned course points and the final's weighting.
- Save resources for later and flag incorrect or unreadable submissions for admins to review. Resource reports require the latest Supabase schema.
- Search approved past papers and notes by course, teacher, semester, or resource type.
- Signed-in students can upload papers and notes as pending submissions; only admins can approve, reject, publish, or delete resources.
- Review, approve, reject, unpublish, and delete resources from the admin workspace.
- Manage departments, add batch plans, edit courses and internship details, and archive/restore academic data from the admin workspace.
- Study-plan edits are stored in Supabase and flow through the student plan viewer, course search, GPA calculator, and resource upload form.
- The Lost & Found page remains a Phase 3 preview.
- Sign in with any Google account to open the student modules; student sign-in opens My Semester and admin sign-in opens the Admin workspace.
- The owner account `mhsandhu65@gmail.com` is provisioned in `public.hub_admins`. Use **Admin ? Add admin** to grant another verified Google account access by email. Existing installations can apply [the admin delegation migration](./supabase/migrations/20261129000000_delegate_hub_admins.sql) in Supabase SQL Editor.
- New submissions trigger a Resend email with a protected review link; the email does not approve resources automatically.

The initial study plan is based on the [official NTU BS(CS) Scheme of Study, Batch 2023–27](https://ntu.edu.pk/kc/uploaded_images/academics/dcs/Web_SOS/BSCS/SOS_BSCS_23.pdf). After running the Supabase schema, import this starter plan once from **Admin → Departments & study plans**. From then on, manage departments and batches there; changes are saved in Supabase rather than requiring code edits.

## Past papers Supabase setup

Install the Supabase client:

```bash
npm install @supabase/supabase-js @supabase/ssr
```

Copy `.env.local.example` to `.env.local`, then set the project URL and public anon key from your Supabase project:

```powershell
Copy-Item .env.local.example .env.local
```

### Connect real papers and notes

1. Create a Supabase project. In **Project Settings → API**, copy the **Project URL** and the **anon/public key**.
2. From the project root, create your local environment file:

   ```powershell
   Copy-Item .env.local.example .env.local
   ```

3. Open `.env.local` and replace the placeholders:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_PUBLIC_KEY
   NEXT_PUBLIC_HUB_ADMIN_EMAIL=mhsandhu65@gmail.com
   HUB_APP_URL=http://localhost:3000
   RESEND_API_KEY=YOUR_RESEND_API_KEY
   RESEND_FROM_EMAIL="NTU Student Hub <onboarding@resend.dev>"
   ```

   Keep the admin email set to the owner account. Create a Resend API key for email alerts; the testing sender only delivers to the email address registered with Resend. A verified domain is required for production sending. Do not put the Supabase `service_role` key or Resend API key in a `NEXT_PUBLIC_` variable or in browser code. Do not send secrets in chat or commit `.env.local`.

4. In the Supabase Dashboard, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it. This creates the resource and study-plan tables, private `past-papers` Storage bucket, and access policies. Re-run the latest file after future schema updates; existing resources and plans are preserved.
5. Restart the Next.js server so it reads the new environment values:

   ```powershell
   # Stop the running server with Ctrl+C, then:
   npm run dev
   ```

6. Configure Google OAuth in Google Cloud and Supabase. Set the Google redirect URI to Supabase's `/auth/v1/callback`, then add the app's `/auth/callback` URL to Supabase's redirect allowlist. The full step-by-step instructions are in [`guide/supabase-guide.md`](./guide/supabase-guide.md).
7. Open the landing page and sign in with Google. The protected modules require an active session; the Supabase schema also enforces authenticated-only resource access.
8. For owner access, sign in with `mhsandhu65@gmail.com` and add that Supabase Auth user's UUID to `public.hub_admins`. Open **Admin ? Add admin** to grant staff access by Google account email.
9. In **Admin → Departments & study plans**, select **Import current plan** once to move the bundled BSCS 2023–27 plan into Supabase. Then add departments/batches or edit courses there.

The app does not bundle sample papers. Until Supabase and Google OAuth are configured, sign-in is unavailable. GPA Calculator entries save only in that browser; study-plan curriculum is managed in Supabase from the admin workspace after the one-time starter-plan import.

## Deadline reminder setup

1. On an existing Supabase project, run [the deadline reminder migration](./supabase/migrations/20261205000000_deadline_reminders.sql) in SQL Editor. A fresh project using the current `supabase/schema.sql` already includes it.
2. Set `SUPABASE_SERVICE_ROLE_KEY` and a strong random `CRON_SECRET` in the hosting provider's server environment. Keep both private. Set `HUB_APP_URL` to the deployed HTTPS origin. Keep the existing `RESEND_API_KEY` and set `RESEND_FROM_EMAIL` to a sender on your verified domain so it can deliver to students' Google account emails.
3. Run `npx web-push generate-vapid-keys` once. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` on the host, then set `VAPID_SUBJECT` to a contact address in the format `mailto:admin@your-domain.example`. Keep the private key secret and reuse the same key pair across deployments. Redeploy so the public key is included in the app.
4. In Supabase, enable **Cron** and **pg_net**. In **Vault**, save the deployment origin as `deadline_app_url` and the same `CRON_SECRET` as `deadline_cron_secret`. In SQL Editor, schedule the job below once. The deployment needs to accept requests to this route from Supabase.

```sql
select cron.schedule('ntu-deadline-reminders', '*/5 4-18 * * *', $job$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'deadline_app_url'), '/')
      || '/api/cron/deadline-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'deadline_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);
```

Cron checks for unfinished deadlines every five minutes from 9 AM to midnight Pakistan time. On the due date, reminders go to the verified sign-in email and to each enabled device. Students enable phone notifications from **My Semester → Deadlines** and approve the permission prompt. On iPhone, students must open the installed app from the Home Screen. Existing browser deadlines sync when a student opens My Semester. They can turn reminders on by editing those deadlines.

## Official timetables

On an existing Supabase project, run [the timetable migration](./supabase/migrations/20261206000000_official_timetables.sql) in SQL Editor. It creates the private image bucket and admin permissions. Fresh projects using `supabase/schema.sql` already include this setup.

In **Admin → Timetables**, upload the class-wise PDF and verify its page assignments. Select **Publish selected pages** to convert the pages to images and publish them. Publishing a page for the same department, batch, semester and section replaces its previous image. The published list supports deleting individual pages or all remaining pages from one upload.

In **My Semester**, choose a department, batch and section. NTU Hub remembers the selection for that account in the current browser or installed app. Tap the image to zoom and scroll.

## Resource approval emails

Apply [the approval email migration](./supabase/migrations/20261207000000_resource_approval_emails.sql) in SQL Editor for an existing Supabase project. Deploy with `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` from a verified sending domain, and the live `HUB_APP_URL`. Approving a resource in the admin workspace sends a thank-you email to the contributor’s verified sign-in address. If delivery fails, use **Retry approval email** on the published resource.
