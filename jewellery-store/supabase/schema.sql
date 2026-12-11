-- Run once in a dedicated Supabase project SQL editor. All prices are INR, whole rupees.
create extension if not exists pgcrypto;
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 2 and 100),
 category text not null check (category in ('Rings','Chains','Bracelets','Earrings')),
 price integer not null check (price > 0),
 image_url text not null default '',
 description text not null default '',
 featured boolean not null default false,
 active boolean not null default true,
 stock integer not null default 0 check (stock >= 0),
 created_at timestamptz not null default now()
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 email text,
 phone text not null,
 shipping_address text not null,
 total integer not null check (total > 0),
 payment_method text not null check (payment_method in ('cod','stripe')),
 payment_status text not null default 'pending' check(payment_status in ('pending','paid','refunded')),
 status text not null default 'placed' check(status in ('placed','confirmed','shipped','delivered','cancelled')),
 stripe_session_id text unique,
 created_at timestamptz not null default now()
);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid not null references public.products(id),
 product_name text not null,
 unit_price integer not null check(unit_price > 0),
 quantity integer not null check(quantity > 0)
);
create index if not exists orders_user_created_idx on public.orders(user_id,created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
create policy "Anyone can view active products" on public.products for select to anon,authenticated using (active=true);
create policy "Customers can view own orders" on public.orders for select to authenticated using ((select auth.uid())=user_id);
create policy "Customers can view own line items" on public.order_items for select to authenticated using (exists(select 1 from public.orders o where o.id=order_id and o.user_id=(select auth.uid())));
grant select on public.products to anon, authenticated;
grant select on public.orders,public.order_items to authenticated;
-- Only server service-role may create/update orders or products; never expose its key client-side.
insert into public.products(id,name,category,price,image_url,description,featured,stock) values
('c91f11bb-5de6-4ad3-b282-aa0000000001','Solstice Signet','Rings',1899,'https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=700&q=85','A polished sculptural signet with a confident silhouette.',true,20),
('c91f11bb-5de6-4ad3-b282-aa0000000002','Orbit Chain','Chains',2499,'https://images.unsplash.com/photo-1611652022419-a9419f74343d?w=700&q=85','An easy everyday chain with effortless layering potential.',true,25),
('c91f11bb-5de6-4ad3-b282-aa0000000003','Arc Cuff','Bracelets',1699,'https://images.unsplash.com/photo-1617038260897-41a1f14a8ca0?w=700&q=85','Refined open cuff for all-day styling.',true,16),
('c91f11bb-5de6-4ad3-b282-aa0000000004','Nova Hoops','Earrings',1299,'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=700&q=85','Clean hoops that work with every look.',false,24),
('c91f11bb-5de6-4ad3-b282-aa0000000005','Duality Ring','Rings',1599,'https://images.unsplash.com/photo-1602173574767-37ac01994b2a?w=700&q=85','A statement ring with a modern dual-band profile.',false,18),
('c91f11bb-5de6-4ad3-b282-aa0000000006','Milan Link','Bracelets',2199,'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?w=700&q=85','Substantial links, minimal details and contemporary charm.',false,15),
('c91f11bb-5de6-4ad3-b282-aa0000000007','Axis Pendant','Chains',2799,'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=700&q=85','An understated pendant designed to move with you.',false,12),
('c91f11bb-5de6-4ad3-b282-aa0000000008','Luna Studs','Earrings',999,'https://images.unsplash.com/photo-1630019852942-f89202989a59?w=700&q=85','Quiet shine with a striking finish.',false,28)
on conflict (id) do nothing;
