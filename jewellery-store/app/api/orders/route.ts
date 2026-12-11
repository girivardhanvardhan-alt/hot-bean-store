import { NextResponse } from "next/server";
import { getIdentity, serverDb } from "@/lib/db";
import Stripe from "stripe";
export const runtime="nodejs";
const bad=(message:string,status=400)=>NextResponse.json({error:message},{status});
export async function POST(req:Request) {
 try {
  const user=await getIdentity(req); if(!user) return bad("Please sign in to place an order",401);
  const b=await req.json();
  if(!Array.isArray(b.items)||b.items.length===0||b.items.length>30) return bad("Invalid cart");
  if(!["cod","stripe"].includes(b.method)) return bad("Invalid payment option");
  if(typeof b.address!=="string"||b.address.trim().length<15||b.address.length>700) return bad("Enter a complete shipping address");
  if(typeof b.phone!=="string"||!/^[+0-9 ()-]{10,18}$/.test(b.phone.trim())) return bad("Enter a valid phone number");
  const quantity=new Map<string,number>();
  for(const i of b.items) {
   if(typeof i.id!=="string"||!Number.isInteger(i.qty)||i.qty<1||i.qty>10) return bad("Invalid item quantity");
   quantity.set(i.id,(quantity.get(i.id)||0)+i.qty);
  }
  if([...quantity.values()].some(q=>q>10)) return bad("Quantity limit exceeded");
  const db=serverDb(), ids=[...quantity.keys()];
  const {data:products,error:err}=await db.from("products").select("id,name,price,stock,active").in("id",ids);
  if(err||!products||products.length!==ids.length||products.some(p=>!p.active||p.stock<(quantity.get(p.id)||0))) return bad("An item is unavailable");
  const subtotal=products.reduce((s,p)=>s+p.price*(quantity.get(p.id)||0),0);
  if(subtotal<1||subtotal>10000000) return bad("Invalid total");
  const orderId=crypto.randomUUID();
  const {error:orderError}=await db.from("orders").insert({id:orderId,user_id:user.id,email:user.email,phone:b.phone.trim(),shipping_address:b.address.trim(),total:subtotal,payment_method:b.method,payment_status:"pending",status:"placed"});
  if(orderError) throw orderError;
  const {error:itemsError}=await db.from("order_items").insert(products.map(p=>({order_id:orderId,product_id:p.id,product_name:p.name,unit_price:p.price,quantity:quantity.get(p.id)})));
  if(itemsError) {await db.from("orders").delete().eq("id",orderId);throw itemsError;}
  if(b.method==="cod") return NextResponse.json({orderId,method:"cod"});
  if(!process.env.STRIPE_SECRET_KEY) {await db.from("orders").delete().eq("id",orderId);return bad("Online payments not yet configured",503);}
  const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);
  const site=process.env.NEXT_PUBLIC_SITE_URL||new URL(req.url).origin;
  const session=await stripe.checkout.sessions.create({mode:"payment",customer_email:user.email||undefined,client_reference_id:orderId,metadata:{order_id:orderId},line_items:products.map(p=>({quantity:quantity.get(p.id),price_data:{currency:"inr",unit_amount:p.price*100,product_data:{name:p.name}}})),success_url:site+"/checkout/success?order="+orderId,cancel_url:site+"/?checkout=cancelled"});
  await db.from("orders").update({stripe_session_id:session.id}).eq("id",orderId);
  return NextResponse.json({orderId,url:session.url,method:"stripe"});
 } catch(e) {console.error("Order creation failed",e);return bad("Checkout unavailable, please try again",500);}
}
export async function GET(req:Request) {
 const user=await getIdentity(req);if(!user) return bad("Sign in required",401);
 try { const {data,error}=await serverDb().from("orders").select("id,total,payment_method,payment_status,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30);if(error)throw error;return NextResponse.json({orders:data});}
 catch{return bad("Could not load orders",500);}
}
