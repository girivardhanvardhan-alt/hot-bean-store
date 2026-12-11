import { NextResponse } from "next/server";
import { serverDb } from "@/lib/db";
import Stripe from "stripe";
export const runtime="nodejs";
export async function POST(request:Request) {
 const secret=process.env.STRIPE_SECRET_KEY, webhook=process.env.STRIPE_WEBHOOK_SECRET;
 if(!secret||!webhook)return NextResponse.json({error:"Not configured"},{status:503});
 const signature=request.headers.get("stripe-signature");
 if(!signature)return NextResponse.json({error:"Missing signature"},{status:400});
 try {
  const stripe=new Stripe(secret), event=stripe.webhooks.constructEvent(await request.text(),signature,webhook);
  if(event.type==="checkout.session.completed") {
   const session=event.data.object, id=session.metadata?.order_id;
   if(id&&session.payment_status==="paid") {
    const db=serverDb();
    await db.from("orders").update({payment_status:"paid",status:"confirmed"}).eq("id",id).eq("stripe_session_id",session.id);
   }
  }
  if(event.type==="checkout.session.expired") {
   const session=event.data.object,id=session.metadata?.order_id;
   if(id) await serverDb().from("orders").update({status:"cancelled"}).eq("id",id).eq("payment_status","pending");
  }
  return NextResponse.json({received:true});
 } catch(error){console.error("Invalid Stripe webhook",error);return NextResponse.json({error:"Webhook rejected"},{status:400});}
}
