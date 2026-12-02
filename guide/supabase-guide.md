# Supabase aur Real Past Papers — Asaan Step-by-Step Guide

Yeh guide NTU Student Hub ko apne Supabase project se connect karne aur asli past papers upload karne ke liye hai. Har step ke baad bataya gaya hai ke aapko kya nazar aana chahiye.

> **Zaroori:** Apni Supabase keys, database password, ya `.env.local` file kisi ko chat mein na bhejein. `service_role` ya `secret` key kabhi website ke code mein na daalein.

## Pehle yeh samajh lein

- Study Plan mein BSCS Batch 2023–27 ka official data pehle se maujood hai.
- GPA Calculator ke marks aur grades student ke apne browser mein save hote hain. Yeh Supabase mein upload nahi hote.
- Past Papers page par approved papers dikhte hain. Signed-in students naye papers/notes upload kar sakte hain; woh admin approval tak pending rehte hain.
- Website ke modules kholne ke liye Google account se sign in zaroori hai. Student sign-in ke baad Study Plan khulta hai; `mhsandhu65@gmail.com` se sign-in par Admin page khulta hai.
- Students Past Papers page se submission kar sakte hain. Approve, reject, publish ya delete sirf owner admin kar sakta hai.
- Study Plan abhi JSON file mein hai; usay staff desk se edit nahi kiya ja sakta. Neeche update steps diye hain.

## Step 1 — Supabase account aur project banayein

1. Browser mein [supabase.com](https://supabase.com) kholein.
2. **Start your project** ya **Sign in** par click karein.
3. Apne account se sign in karein.
4. Dashboard mein **New project** par click karein.
5. Organization poochhe to apni organization select karein ya nayi banayein.
6. Project name likhein, misal ke taur par `ntu-student-hub`.
7. Database password banayein. Isay private jagah par save karein. Website setup mein yeh password nahi chahiye.
8. Region mein apne qareeb available region select karein.
9. **Create new project** par click karein aur project tayyar hone ka intezar karein.

**Is step ka natija:** Supabase Dashboard mein aapka project khul jana chahiye.

## Step 2 — Project URL aur public key copy karein

1. Apne Supabase project ke Dashboard mein rahein.
2. **Project Settings** kholein.
3. **API** ya **API Keys** section kholein. Dashboard ke version ke mutabiq naam thora mukhtalif ho sakta hai.
4. **Project URL** copy karein. Yeh aam tor par `https://...supabase.co` jaisa hota hai.
5. **anon / public** key copy karein. Agar naye dashboard mein **Publishable key** likha aaye, to woh public key istemal karein.

> **Sirf public/anon/publishable key use karein.** `service_role`, `secret`, ya database password ko `NEXT_PUBLIC_` wali setting mein kabhi na daalein.

**Is step ka natija:** Aapke paas Project URL aur ek public key honi chahiye. Inhein chat mein paste na karein.

## Step 3 — Project mein `.env.local` file banayein

1. VS Code mein NTU Student Hub wala folder kholein — woh folder jahan `package.json` file nazar aati hai.
2. VS Code mein **Terminal → New Terminal** kholein. Terminal PowerShell ho sakta hai.
3. Neeche wala command chalayein. Agar `.env.local` pehle se maujood hai to command usay dobara nahi banayega:

   ```powershell
   if (-not (Test-Path .env.local)) { Copy-Item .env.local.example .env.local }
   ```

4. File kholne ke liye chalayein:

   ```powershell
   notepad .env.local
   ```

5. Supabase values aur email settings check karein:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_OR_ANON_KEY
   NEXT_PUBLIC_HUB_ADMIN_EMAIL=mhsandhu65@gmail.com
   HUB_APP_URL=http://localhost:3000
   RESEND_API_KEY=YOUR_RESEND_API_KEY
   RESEND_FROM_EMAIL="NTU Student Hub <onboarding@resend.dev>"
   ```

   Pehli do lines mein apna Supabase Project URL aur public key paste karein. Admin email ko `mhsandhu65@gmail.com` hi rakhein. `HUB_APP_URL` local testing ke liye `http://localhost:3000` hai. Resend se API key banakar `RESEND_API_KEY` mein paste karein—key ko chat mein kabhi share na karein. Filhal `onboarding@resend.dev` sender sirf Resend account ke apne email par test email bhej sakta hai; doosre recipients/production ke liye apna domain verify karke `RESEND_FROM_EMAIL` ko us domain par set karein.

6. Notepad mein **File → Save** karein, phir Notepad band karein.

**Is step ka natija:** `.env.local` project ke usi folder mein honi chahiye jahan `package.json` hai. Is file ko GitHub par upload ya kisi ko share nahi karna.

## Step 4 — Database aur file storage setup karein

Yeh step Supabase ko batata hai ke papers kahan save karne hain aur kaun se papers signed-in students ko dikhane hain.

1. VS Code mein project ke `supabase` folder ke andar [schema.sql](../supabase/schema.sql) file kholein.
2. File ka poora text select karein: **Ctrl+A**, phir copy karein: **Ctrl+C**.
3. Browser mein Supabase Dashboard kholein aur apna project select karein.
4. Baayein taraf **SQL Editor** par click karein.
5. **New query** par click karein.
6. Khali query box mein SQL paste karein: **Ctrl+V**.
7. **Run** button par click karein.
8. Neeche result check karein. `Success` ya `Success. No rows returned` aaye to setup ho gaya.

Is SQL se `resources`, `study_plan_departments`, aur `study_plans` tables, private `past-papers` file bucket, staff-access list, aur access rules banenge. Signed-in students papers submit kar sakte hain, magar woh admin approval tak vault mein nahi dikhte. Sirf admin resources aur academic plans manage kar sakta hai. Agar aap pehle purani schema chala chuke hain, updated poori file dobara Run karein. Yeh existing resources ya plans delete nahi karti; purane plan table ke credit-hours column ko bhi compatible numeric type mein migrate karti hai.

**Agar error aaye:** Pehle dekhein ke SQL Editor sahi project ka hai aur aapne poori updated `schema.sql` file paste ki thi. `policy ... already exists` aaye to purana SQL Editor query replace karein: project wali latest file kholein, **Ctrl+A → Ctrl+C**, SQL Editor mein **Ctrl+A → Ctrl+V**, phir **Run** karein. Error message ko padhein; apni keys ya database password kisi ke saath share na karein.

## Step 5 — Google sign-in set up karein (sirf ek baar)

Yeh step tamam students ke sign-in ke liye zaroori hai. Is setup ke baad koi bhi Google account se sign in kar sakta hai.

### 5A — Google Cloud mein OAuth client banayein

1. [Google Cloud Console](https://console.cloud.google.com/) kholein aur project select ya create karein.
2. **Google Auth Platform** kholein. Pehli dafa ho to **Get started** se branding/audience setup complete karein. Testing mode mein test users add karna zaroori ho sakta hai; public users ke liye Google ki publishing/verification requirements follow karein.
3. **Clients → Create client** select karein. Application type **Web application** rakhein.
4. Client ko naam dein, misal `NTU Student Hub`.
5. Supabase Dashboard mein **Authentication → Sign In / Providers → Google** kholein. Wahan se Supabase ka callback URL copy karein; yeh aam tor par `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback` hota hai.
6. Google Cloud ke **Authorized redirect URIs** mein woh Supabase callback URL paste karein. **Authorized JavaScript origins** mein apni live website ka origin aur local origin `http://localhost:3000` add karein. LAN se chalate hain to `http://192.168.150.46:3000` bhi add karein.
7. Google client create karke **Client ID** aur **Client secret** copy karein. Secret ko private rakhein.

### 5B — Supabase mein Google provider enable karein

1. Supabase Dashboard mein **Authentication → Sign In / Providers → Google** kholein.
2. Provider **Enable** karein. Google ka **Client ID** aur **Client secret** yahan paste karke Save karein. Google secret ko `.env.local`, website code, ya chat mein na daalein.
3. Supabase mein **Authentication → URL Configuration** kholein.
4. **Site URL** apni local testing ke liye `http://localhost:3000` rakhein. Live website publish karne ke baad yahan live domain set karein.
5. **Redirect URLs** allowlist mein yeh URLs add karein:
   - `http://localhost:3000/auth/callback`
   - `http://192.168.150.46:3000/auth/callback` (sirf agar isi LAN address se website test karte hain)
   - `https://YOUR-LIVE-DOMAIN/auth/callback` (website deploy hone ke baad)
6. Save karein. Google Console ka callback Supabase wala URL hai; Supabase allowlist mein app ka `/auth/callback` URL hai—dono alag hain.

**Is step ka natija:** Supabase Google provider enabled ho aur redirect allowlist mein aapke test URL maujood hon.

## Step 6 — Pehli dafa Google se sign in karein

1. `.env.local` mein Supabase URL, public key, admin email, aur Resend settings sahi hon, phir dev server restart karein.
2. `http://localhost:3000` kholein aur **Sign in with Google** par click karein.
3. `mhsandhu65@gmail.com` se sign in karne par Admin page khulta hai; doosre Google accounts Study Plan par jaate hain.
4. Website ke module pages ab sign-in ke baghair nahi khulenge. Sign out ke baad protected page kholne par landing page par wapas bheja jayega.

## Step 7 — Apne owner Google account ko authorize karein

Owner account `mhsandhu65@gmail.com` ka UUID `hub_admins` mein hona chahiye. Kisi doosre account ko is table mein add na karein.

1. Website ke landing page se apne owner Google account ke saath sign in karein.
2. Supabase Dashboard mein **Authentication → Users** kholein. Aapka Google account nazar aana chahiye. Uska **User ID / UUID** copy karein—email nahi.
3. Supabase **SQL Editor → New query** kholein. Neeche `PASTE-USER-UUID-HERE` ko copied UUID se replace karke **Run** karein:

   ```sql
   insert into public.hub_admins (user_id)
   values ('PASTE-USER-UUID-HERE')
   on conflict (user_id) do nothing;
   ```

4. Admin email `mhsandhu65@gmail.com` rakhein aur kisi aur account ka UUID `hub_admins` mein add na karein.
5. Additional staff ke liye **Admin ? Add admin** kholein aur unka Google account email enter karein. Existing projects pehle [admin delegation migration](../supabase/migrations/20261129000000_delegate_hub_admins.sql) Supabase SQL Editor mein run karein. Added staff usi Google account se sign in karke Admin workspace khol sakte hain.

**Staff access wapas lene ke liye** **Admin ? Add admin ? Remove access** use karein. Existing projects mein pehle [admin removal migration](../supabase/migrations/20261202000000_remove_hub_admin.sql) run karein.

## Step 8 — Website restart karke connection check karein

1. VS Code terminal mein agar `npm run dev` chal raha hai to **Ctrl+C** dabakar band karein.
2. Project folder ke terminal mein yeh chalayein:

   ```powershell
   npm run dev
   ```

3. Browser mein `http://localhost:3000` kholein, Google se sign in karein, phir Past Papers page par jayein.

**Connection sahi ho to:** Google sign-in ke baad owner ko Admin page aur students ko Study Plan dikhna chahiye. Past Papers mein approved resources aur **Upload paper** button hota hai. Submission ke baad Resend configured ho to admin ko review email aati hai.

## Resend email alerts set up karein

1. [Resend](https://resend.com) par account banayein ya sign in karein. Testing sender se email receive karne ke liye Resend account ka email `mhsandhu65@gmail.com` hona chahiye.
2. Resend dashboard mein **API Keys** se nayi API key banayein.
3. API key ko `.env.local` ki `RESEND_API_KEY=` line mein paste karke save karein. Key ko browser code ya chat mein na daalein.
4. Local testing mein sender `onboarding@resend.dev` reh sakta hai. Production ya Resend account ke email se alag recipient ke liye apna email domain Resend mein verify karein, phir `RESEND_FROM_EMAIL` ko verified domain ke sender address par set karein.
5. Local email ka **Review submission** button isi computer ke `localhost` par khulta hai jab dev server chal raha ho. Phone ya bahar se kholne ke liye pehle website ko public HTTPS URL par deploy karke `HUB_APP_URL` ko us URL par set karein.

Email ka button admin review page kholta hai—email par click karne se paper automatically approve nahi hota. Approval ke liye admin ko Google se signed in hona aur dashboard par **Approve & publish** dabana zaroori hai.

## Step 9 — Student ke taur par paper upload karein

1. Study Plan se course ka code/title note karein.
2. **Past Papers** kholein aur **Upload paper** dabayein.
3. Course search karein aur suggestions mein se sahi course select karein.
4. Resource type (`Midterm`, `Final`, `Quiz`, ya `Notes`), teacher name, aur year/term bharein.
5. Contributor name optional hai; khali chhorne par `Anonymous` use hoga. Batch bhi optional hai.
6. PDF, JPG, ya PNG file choose karein. File 10 MB ya us se chhoti honi chahiye.
7. Submit karein. Success message aayega ke resource admin approval ke baad publish hoga.

Students approved resources ko **Preview** ya **Download** kar sakte hain. Pending submission vault mein public ko nahi dikhegi. Student account approve, reject, publish, ya delete nahi kar sakta.

## Step 10 — Website se paper approve, reject ya delete karein

1. Step 7 mein authorized Google account se sign in karein.
2. Header mein **Admin** link dabayein, ya `http://localhost:3000/admin` kholein.
3. Email mein **Review submission** dabane par Pending list us request ko filter karke kholti hai. **Preview file** dabakar file check karein.
4. Naya resource add karne ke liye **Add resource** dabayein, course/type/teacher/term bharein aur PDF/JPG/PNG (10 MB max) choose karein. Upload pending rahega.
5. Theek paper ke liye **Approve & publish** dabayein. Ab signed-in students ke vault mein aayega.
6. Theek na ho to **Reject** dabayein. Approved paper hatana ho to **Unpublish** dabayein.
7. Record aur file permanently mitane hon to **Delete permanently** dabakar confirmation karein. Yeh undo nahi hota.
8. **Sign out** dabayein. Owner aur added Google accounts ko admin access milta hai.

**Is step ka natija:** Student submissions `pending` rehti hain jab tak admin approve na kare. Supabase Table Editor mein status manually badalne ki zaroorat nahi.

## Step 11 — Mazeed papers add karein

Students **Past Papers → Upload paper** se resources bhej sakte hain. Owner ko email alert milta hai; Admin page ke **Pending** tab mein review karke approve/reject karein. Admin khud bhi **Add resource** use kar sakta hai.

## Study plans aur subjects manage karna

Schema update ke baad admin ab dashboard se department, batch aur subjects manage kar sakta hai. Yeh changes Supabase mein save hote hain aur students ke Study Plan, course search, GPA Calculator, aur upload course list mein istemal hote hain.

1. Owner account `mhsandhu65@gmail.com` se sign in karke website ke header mein **Admin** kholein.
2. **Departments & study plans** tab kholein.
3. Pehli dafa **Import current plan** dabayein. Is se existing BSCS Batch 2023–27 curriculum admin ke liye editable ho jayega. Yeh one-time step hai.
4. **Departments** section se department add, rename, ya archive/restore karein. Department code chhote letters/numbers mein rakhein, jaise `bsee`.
5. **New batch plan** mein department, batch code (jaise `2024-28`) aur batch label bharein. Pichle plan ko copy karke naye batch ki subjects update kar sakte hain, ya empty semesters se shuru karein.
6. Plan select karke har semester mein course code, title, credit hours aur category edit karein. **Add subject** ya trash icon se subjects add/remove karein. Internship aur total credits bhi update kiye ja sakte hain.
7. **Save changes** dabayein. **Visible to students** checked ho to active plan students ko nazar aayega. Purane plan ko **Archive** karein; archive reversible hai aur data permanently delete nahi hota.
8. Student side par `/study-plan`, `/gpa-calculator`, aur course search refresh karke changes verify karein.

**Ahm:** GPA entries students ke apne browser mein save hoti hain. Curriculum update ke baad purani saved course entries purane subjects dikha sakti hain. Aise mein student GPA Calculator mein **Reset saved courses** karke current plan dobara load kare. Is se Supabase ke papers ya study plans delete nahi hote.

**Save error aaye:** Red error box mein ab Supabase ka exact database message dikhega. Latest poori `schema.sql` dobara Supabase SQL Editor mein run karein, Admin page reload karein, aur phir Save karein. Batch code har department ke andar unique hona chahiye. Student ka already-open page changes ko focus/refresh par ya 30 seconds ke andar dobara fetch karta hai.

## Agar kaam na kare — aam masail

### Google sign-in kaam nahi kar raha

- Confirm karein ke `.env.local` mein dono values sahi hain.
- Check karein ke file `package.json` ke saath project root mein hai, `app` folder ke andar nahi.
- Har value ek hi line par ho; quotes aur extra spaces na hon.
- `npm run dev` ko **Ctrl+C** se band karke dobara chalayein.
- Google OAuth Client ID/secret Supabase provider mein save hain, Google secret code mein nahi.
- Google Console ka callback Supabase ka `/auth/v1/callback` hai; Supabase allowlist mein app ka `/auth/callback` hona chahiye.
- Testing mode enabled ho to apna Google account Google Auth Platform ke test users mein add karein.

### Student upload fail ho rahi hai

Updated [schema.sql](../supabase/schema.sql) Supabase SQL Editor mein dobara run karein. Yeh signed-in students ko sirf pending submission aur file upload ki permission deta hai; approval, rejection, update aur delete admin-only rehte hain.
- Student ko Google se sign in hona chahiye.
- Supabase **Storage** mein private `past-papers` bucket bana hua ho.
- PDF/JPG/PNG file 10 MB se chhoti ho.
- SQL Editor mein poori updated schema successful run hui ho.
- Pending upload vault mein turant nahi dikhegi; admin ko private desk ke **Pending** tab mein dikhegi.

### Owner Admin page 404 deta hai ya nahi khulta

- NTU Hub se Google sign out karke dobara `mhsandhu65@gmail.com` se sign in karein; Supabase Dashboard ka login NTU Hub ka login nahi hota.
- `.env.local` mein `NEXT_PUBLIC_HUB_ADMIN_EMAIL=mhsandhu65@gmail.com` hona chahiye.
- Is Google account ka UUID `public.hub_admins` mein hona chahiye. Updated [schema.sql](../supabase/schema.sql) Supabase SQL Editor mein dobara run karein, phir Step 7 ka UUID insert chalayein.
- `localhost` se Hub mein sign in kiya ho to `http://localhost:3000/admin` kholein. LAN IP se sign in kiya ho to usi IP par `/admin` kholein—dono ke login sessions alag hain.
- `.env.local` badalne ke baad dev server restart karein.

### Website khul rahi hai, lekin buttons/click kaam nahi karte

- Agar isi computer par dekh rahe hain, `http://localhost:3000` kholein.
- Agar `http://192.168.150.46:3000` se kholna hai, project config mein yeh LAN address allow kiya gaya hai. Config change ke baad terminal mein **Ctrl+C** karke `npm run dev` dobara chalayein, phir browser refresh karein.
- Agar computer ka LAN IP badal gaya ho, `next.config.ts` mein `allowedDevOrigins` ke andar naya IP likhein aur dev server restart karein.
- Agar Next.js hydration error mein `bis_skin_checked` attribute nazar aaye, browser extension (aksar antivirus/web-protection extension) page HTML badal rahi hoti hai. Local website ke liye us extension ko temporarily disable karein ya Incognito window mein extensions off karke test karein, phir hard refresh karein.

### Google se wapas aane ke baad landing page par error aata hai

- Ek hi browser aur ek hi address istemal karein: agar Google sign-in `localhost` se shuru kiya, callback allowlist mein `http://localhost:3000/auth/callback` ho; agar LAN IP se shuru kiya, usi IP ka `/auth/callback` allowlisted ho.
- `session` error aaye to Supabase callback exchange fail hua; dev terminal mein `[auth/callback]` wala error dekhein. OAuth flow ko usi browser tab mein dobara shuru karein.
- Google sign-in page khul jana batata hai ke button aur Google provider tak request ja rahi hai. Google account ki password ya verification code chat mein kabhi share na karein.

### Admin desk se upload par error aata hai

- SQL Editor mein latest Step 4 schema successful hui thi, yeh verify karein.
- File PDF/JPG/PNG aur 10 MB ya us se chhoti ho.
- Supabase **Storage** mein `past-papers` bucket bana hua hai, yeh check karein.
- File upload ho jaye magar form error de to `resources` table check karein. Mumkin hai metadata save na hui ho; ek hi file baar baar upload karne se pehle table dekh lein.
- Agar form 60 seconds se zyada `Uploading file…` ya `Saving details…` dikhaye, timeout ke baad error nazar aayega. Dobara submit karne se pehle Storage bucket aur `resources` table check karein, taa-ke duplicate paper na bane.

### Admin ko submission email nahi aati

- Resend API key `.env.local` ki `RESEND_API_KEY` mein save karke dev server restart karein.
- `onboarding@resend.dev` se testing email sirf Resend account ke apne email par deliver hoti hai. `mhsandhu65@gmail.com` us Resend account ka email hona chahiye.
- Production sender ke liye Resend mein apna domain verify karke `RESEND_FROM_EMAIL` ko verified sender par set karein.
- Email na aaye tab bhi student ki submission Supabase mein `pending` save hoti hai; admin page ke Pending tab se manually review karein.

### Paper upload hua, lekin student vault mein nahi dikh raha

`resources` table mein us paper ka `status` check karein. Sirf `approved` papers signed-in student vault mein dikhte hain. Status update ke baad website refresh karein.

## Aapko kya manually dena hai?

Supabase khud internet se NTU ke papers dhoondh kar nahi daalta. Students Past Papers page se upload karte hain; owner admin email alert ya `/admin` ke Pending tab se review karke approve karta hai. Naye batches aur departments ab owner admin panel ke **Departments & study plans** tab se add kiye ja sakte hain.
