import { NextResponse } from "next/server";
import { isAdmin, serverDb } from "@/lib/db";
export const runtime="nodejs";
const denied=()=>NextResponse.json({error:"Admin access required"},{status:403});
export async function GET(req:Request){
 if(!(await isAdmin(req)))return denied();
 const db=serverDb(),[orders,products]=await Promise.all([db.from("orders").select("*").order("created_at",{ascending:false}).limit(100),db.from("products").select("*").order("created_at",{ascending:false})]);
 if(orders.error||products.error)return NextResponse.json({error:"Dashboard unavailable"},{status:500});
 return NextResponse.json({orders:orders.data,products:products.data});
}
export async function POST(req:Request){
 if(!(await isAdmin(req)))return denied();
 const body=await req.json();
 if(typeof body.name!=="string"||body.name.trim().length<2||typeof body.category!=="string"||!["Rings","Chains","Bracelets","Earrings"].includes(body.category)||!Number.isInteger(body.price)||body.price<1||body.price>1000000||!Number.isInteger(body.stock)||body.stock<0) return NextResponse.json({error:"Invalid product"},{status:400});
 const {error}=await serverDb().from("products").insert({name:body.name.trim().slice(0,100),category:body.category,price:body.price,stock:body.stock,description:String(body.description||"").slice(0,500),image_url:String(body.image_url||"").slice(0,1000),active:true,featured:false});
 return error?NextResponse.json({error:"Could not create product"},{status:500}):NextResponse.json({ok:true});
}
export async function PATCH(req:Request){
 if(!(await isAdmin(req)))return denied();
 const body=await req.json();
 if(body.type==="order"&&typeof body.id==="string"&&["placed","confirmed","shipped","delivered","cancelled"].includes(body.status)){
  const {error}=await serverDb().from("orders").update({status:body.status}).eq("id",body.id);
  return error?NextResponse.json({error:"Update failed"},{status:500}):NextResponse.json({ok:true});
 }
 if(body.type==="product"&&typeof body.id==="string"&&typeof body.active==="boolean"){
  const {error}=await serverDb().from("products").update({active:body.active}).eq("id",body.id);
  return error?NextResponse.json({error:"Update failed"},{status:500}):NextResponse.json({ok:true});
 }
 return NextResponse.json({error:"Invalid update"},{status:400});
}
