# NTU Student Hub ko host karne ki guide

Is project ke liye recommended setup:

- **Vercel:** Next.js website, API routes aur server-side code
- **Supabase:** Database, Google login, study plans aur uploaded files
- **Resend:** Admin email notifications

Vercel par deploy karne se Supabase ka data Vercel par move nahi hota. Agar aapka existing Supabase project sahi chal raha hai, usi ko use karte rahein.

## 1. Local project ready karein

VS Code mein project folder khol kar Terminal mein yeh commands chalayein:

```powershell
npm install
npm run lint
npm test
npm run build
```

In commands mein koi error aaye to pehle usay fix karein. `.gitignore` pehle se `.env*`, `node_modules`, `.next`, aur `.vercel` ko ignore karta hai.

Check karein ke `.env.local` Git mein include na ho:

```powershell
git check-ignore .env.local
git status --short
```

`git check-ignore` ko `.env.local` ka path dikhana chahiye. `git status --short` mein `.env.local` listed nahi hona chahiye. **Apni API keys ya `.env.local` GitHub par kabhi upload na karein.**

## 2. Project GitHub par upload karein

1. [GitHub](https://github.com/) par sign in karein.
2. **New repository** banayein. Repository ko private rakhna behtar hai.
3. VS Code Terminal mein project folder ke andar yeh commands chalayein:

```powershell
git init -b main
git add .
git status --short
git commit -m "Prepare NTU Student Hub for deployment"
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

`YOUR-USERNAME` aur `YOUR-REPOSITORY` ko apni GitHub details se replace karein. `git init` par pehle se Git repository ka message aaye to us command ko dobara na chalayein; baqi commands se pehle `git status` check karein.

## 3. Vercel par website deploy karein

1. [Vercel](https://vercel.com/) par GitHub account se sign in karein.
2. **Add New → Project** chunein.
3. Apni GitHub repository ke saamne **Import** dabayein.
4. Vercel ko **Next.js** framework detect karne dein. Root Directory project ka root rehne dein.
5. Abhi environment variables add nahi kiye to pehle **Deploy** ke bajaye **Environment Variables** set karein (Step 4).
6. Variables save karne ke baad **Deploy** karein.
7. Deployment complete hone par Vercel aapko `https://....vercel.app` address dega. Isay `PRODUCTION_URL` ke taur par note karein.

Next.js project Vercel par Git se connect ho to `main` branch par har push ke baad nayi production deployment ban sakti hai. [Vercel Next.js deployment](https://vercel.com/docs/frameworks/full-stack/nextjs)

## 4. Vercel environment variables set karein

Vercel mein **Project → Settings → Environment Variables** kholein. `.env.local` se values copy karke neeche diye gaye names add karein. **Value yahan chat ya GitHub par paste na karein.**

| Variable | Value / kaam |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project ka Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase ka public/anon key |
| `NEXT_PUBLIC_HUB_ADMIN_EMAIL` | Admin/owner ka email; project mein `mhsandhu65@gmail.com` |
| `RESEND_API_KEY` | Resend dashboard se API key; secret rakhein |
| `RESEND_FROM_EMAIL` | Resend mein verified sender, misaal: `NTU Student Hub <hub@yourdomain.com>` |
| `HUB_APP_URL` | Vercel ka production URL, misaal: `https://your-project.vercel.app` |

Har variable ke liye **Production** environment select karein. Agar variables add ya change karne ke baad site deploy ho chuki hai, **Deployments → latest deployment → Redeploy** karein. Environment variables nayi deployment par apply hote hain.

`NEXT_PUBLIC_` wale variables browser code mein ja sakte hain; is liye in mein secret keys na rakhein. `RESEND_API_KEY` ko `NEXT_PUBLIC_` prefix na dein.

## 5. Supabase database aur files tayyar karein

### Agar aapka existing Supabase project hai

- Usi project ko use karein; naya project banane ki zaroorat nahi.
- Vercel variables mein usi project ka URL aur anon key set karein.
- SQL dobara run na karein agar aapka schema pehle se latest hai.
- `supabase/migrations/` mein koi migration pending ho to sirf pending migration apply karein. Ek migration ko baar baar ya ghalat order mein run na karein.
- Likes/comments ke liye `20261203000000_resource_interactions.sql` aur us ke baad `20261204000000_public_resource_like_counts.sql` production SQL Editor mein apply honi chahiye, agar yeh dono abhi tak apply nahi ki gayin.

### Agar naya Supabase project bana rahe hain

1. [Supabase](https://supabase.com/) par project banayein. Region apne zyada tar students ke qareeb available location se chunein.
2. **Project Settings → API** se Project URL aur public/anon key hasil karke Step 4 mein add karein.
3. Supabase dashboard ke **SQL Editor** mein `supabase/schema.sql` ka poora content run karein. Yeh project ki current base schema aur required policies/storage setup rakhta hai.
4. Fresh setup par `schema.sql` run karne ke baad usi schema ko banane wali migrations dobara run na karein. Agar kisi existing database ko upgrade kar rahe hain, sirf uski abhi tak apply na hui migrations ko filename/timestamp ke order mein run karein.

## 6. Google sign-in ko production URL se jorein

1. Supabase mein **Authentication → URL Configuration** kholein.
2. **Site URL** mein apna production address set karein, misaal `https://your-project.vercel.app`.
3. **Redirect URLs** mein yeh add karein:

```text
https://your-project.vercel.app/auth/callback
```

4. Agar custom domain bhi use karte hain to us domain ka `/auth/callback` URL bhi add karein.
5. Supabase mein **Authentication → Providers → Google** kholein. Wahan dikhaye gaye Supabase callback URL ko Google Cloud Console ke OAuth client mein **Authorized redirect URI** ke taur par rakhein. Yeh Supabase callback hai, Vercel URL nahi.
6. Google OAuth Client ID aur Client Secret Supabase Google provider mein set honay chahiye.

Supabase redirect allow-list mein wohi production URL rakhein jo aap istemal karenge. [Supabase redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls)

## 7. Owner admin access confirm karein

1. Production website khol kar `mhsandhu65@gmail.com` se Google sign-in karein. Is se production Supabase project mein user account banega.
2. Supabase **SQL Editor** mein yeh query chalayein, agar owner ko pehle se `hub_admins` table mein add nahi kiya:

```sql
insert into public.hub_admins (user_id)
select id
from auth.users
where lower(email) = 'mhsandhu65@gmail.com'
on conflict (user_id) do nothing;
```

3. Sign out karke dobara sign in karein aur `/admin` khol kar owner access check karein.

Admin access ke liye Vercel ka `NEXT_PUBLIC_HUB_ADMIN_EMAIL` aur Supabase ka `hub_admins` record dono durust honay chahiye.

## 8. Resend email notifications check karein

1. Vercel mein `RESEND_API_KEY` add karein.
2. Apna domain Resend mein verify karein; `RESEND_FROM_EMAIL` mein usi verified domain ka sender use karein.
3. `HUB_APP_URL` ko deployed production URL par set karein.
4. Vercel deployment redeploy karein.
5. Production site se ek test submission/report karke admin inbox check karein. Email ke link par click karke dekhein ke woh production `/admin` par ja raha hai.

Email review links ab Vercel ke production deployment URL se bhi ban sakte hain agar `HUB_APP_URL` set na ho. Custom domain ke liye `HUB_APP_URL` ko usi final domain par set karna behtar hai.

PWA icon update ke baad phone se purani installed app remove karke website ko dobara install karein; mobile browsers purana icon cache kar sakte hain.

## 9. Production par poora test karein

In cheezon ko deployed URL par alag alag check karein:

- Student Google sign-in aur sign-out
- Owner sign-in aur `/admin` access
- Study plans aur departments load hona
- Admin se study-plan changes save aur student page par dikhna
- PDF study-plan import, preview aur draft save
- Resource upload, admin approval, aur student download
- Resource report/feedback aur admin email notification
- Mobile browser par navigation aur pages

PDF import browser mein hota hai. Project ka `postinstall` script PDF worker ko build ke liye copy karta hai; deployment par `npm install` chalne dena zaroori hai.

## 10. Baad mein changes publish karna

Code change ke baad:

```powershell
git add .
git commit -m "Describe your update"
git push
```

`main` par push karne ke baad Vercel nayi production deployment build karega. Vercel **Deployments** tab mein build logs check karein; build fail ho to purani successful deployment aam tor par live rehti hai.

## Free plan aur speed ke bare mein

- Vercel Hobby free hai, lekin usage limits aur personal/non-commercial use ki shartein hain. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- Supabase Free project ek hafta inactivity ke baad pause ho sakta hai; us ke baad pehli request slow ho sakti hai. Regular students ke liye hamesha available backend chahiye to Supabase paid plan consider karein. [Supabase pricing](https://supabase.com/pricing)
- Free hosting par bilkul zero delay ki guarantee nahi hoti. Deployment ke baad Vercel aur Supabase dashboards mein usage, logs, aur errors monitor karein.
