import { createClient } from "@supabase/supabase-js";
export function publicDb() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url || !key) return null;
 return createClient(url,key,{auth:{persistSession:false}});
}
export function serverDb() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url || !key) throw new Error("Supabase server credentials missing");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function getIdentity(request:Request) {
 const token=request.headers.get("authorization")?.replace(/^Bearer /i,"");
 if(!token) return null;
 const db=publicDb(); if(!db)return null;
 const {data,error}=await db.auth.getUser(token);
 return error ? null : data.user;
}
export async function isAdmin(request:Request) {
 const user=await getIdentity(request);
 return Boolean(user && process.env.ADMIN_EMAIL && user.email?.toLowerCase()===process.env.ADMIN_EMAIL.toLowerCase());
}
