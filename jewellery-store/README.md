# AURÉL — Unisex Jewellery Store
Full-stack Next.js + Supabase + Stripe/COD starter. Built as a separate folder on a GitHub feature branch so the existing coffee website remains unchanged.

## Run locally
1. Open the jewellery-store folder in VS Code.
2. Install Node.js LTS and run npm install, then npm run dev.
3. Visit http://localhost:3000.
Without environment settings, the product catalogue uses sample data (demo browsing only); orders and sign-in require Supabase.

## Connect Supabase
Create a dedicated Supabase project. Run supabase/schema.sql in its SQL Editor. Configure .env.local from .env.example using your own project credentials.
Enable email/password auth in Supabase Authentication. Admin access is restricted to a verified Supabase-authenticated user whose email exactly matches server-side ADMIN_EMAIL. Never commit .env.local or use a service-role key in public code.

## Stripe payments
Supply STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in server environment variables. Create a Stripe webhook endpoint at https://YOUR_DOMAIN/api/stripe/webhook and subscribe to checkout.session.completed and checkout.session.expired.
Stripe availability and account eligibility vary by merchant country. Use test credentials first. COD orders are stored pending and can be managed in /admin.
A Stripe redirect alone does not mark payment paid; only the verified webhook does.

## Deployment
Import this repository into Vercel with Root Directory set to jewellery-store and add all environment variables. Set NEXT_PUBLIC_SITE_URL to the deployed https URL. A deployment URL is not provisioned by committing source code to GitHub.

## Important production checks
- Set up legal policies, support contact, taxes, shipping/returns and real product images/prices before taking real orders.
- Add transactional emails, stock reservation/deduction, rate limiting, CAPTCHA and tax/shipping logic for a production store.
- Test real checkout, refunds, webhook retries and fulfillment. Avoid publishing demo contact information.
- This is an initial production-oriented codebase, not an activated payment merchant account.
