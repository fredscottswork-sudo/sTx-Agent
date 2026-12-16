import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
export async function middleware(request:NextRequest){
 let response=NextResponse.next({request});
 if(['/lab','/api/public-lab','/companion','/downloads/aviator-local-companion.zip','/downloads/aviator-local-companion.zip.sha256'].includes(request.nextUrl.pathname))return response;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)return response;
 const db=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll:values=>{values.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});values.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});
 await db.auth.getUser();return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|api/health).*)']};
