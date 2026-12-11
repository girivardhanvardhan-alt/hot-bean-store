import { NextResponse } from "next/server";
import { initialProducts } from "@/lib/catalog";
import { publicDb } from "@/lib/db";
export const dynamic="force-dynamic";
export async function GET() {
 const db=publicDb();
 if(!db) return NextResponse.json({products:initialProducts,demo:true});
 const {data,error}=await db.from("products").select("id,name,category,price,image_url,description,featured,stock").eq("active",true).order("created_at",{ascending:false});
 if(error) return NextResponse.json({error:"Could not load products"},{status:500});
 return NextResponse.json({products:data,demo:false});
}
