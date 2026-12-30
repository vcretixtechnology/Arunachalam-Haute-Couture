import {createClient} from "npm:@supabase/supabase-js@2.89.0"
const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}})
const table=(name:string)=>client.from("boutique_"+name)
const headers={"Access-Control-Allow-Origin":"https://vcretixtechnology.github.io","Access-Control-Allow-Headers":"content-type,x-studio","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Cache-Control":"no-store"}
const reply=(obj:unknown,status=200)=>Response.json(obj,{headers,status})
const fail=(message:string,status=400)=>reply({message},status)
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,"0")).join("")
function check(condition:unknown){if(!condition)throw Error("invalid")}
function field(s:string,len:number){check(typeof s==="string"&&s.trim()&&s.length<=len);return s.trim()}
async function upload(bytes:Uint8Array,privateFile=false){
 check(bytes.length<=8388608&&bytes.length>24)
 const magic=(a:number[])=>a.every((v,i)=>bytes[i]===v)
 const type=magic([255,216,255])?"jpeg":magic([137,80,78,71,13,10,26,10])?"png":magic([82,73,70,70])&&String.fromCharCode(...bytes.slice(8,12))==="WEBP"?"webp":""
 check(type)
 const path=crypto.randomUUID()+"."+type
 const bucket=client.storage.from(privateFile?"boutique-references":"boutique-designs")
 const {error}=await bucket.upload(path,bytes,{contentType:"image/"+type})
 if(error)throw error
 return privateFile?path:bucket.getPublicUrl(path).data.publicUrl
}
async function change(d:any,p:any){
 const g=p.group,a=p.action
 if(g==="categories"){
  const names:string[]=d.categories,old=p.old
  check(old===undefined||names.includes(old))
  const affected=d.collection.filter((x:any)=>x.detail===old)
  if(a==="delete"){
   check(names.length>1&&names.includes(old))
   if(affected.length)check(names.includes(p.target)&&p.target!==old)
   for(const x of affected)x.detail=p.target
   names.splice(names.indexOf(old),1)
  }else{
   check(a==="save")
   const name=field(p.name,40)
   check(![...names.filter(n=>n!==old),"All pieces","Featured pieces"].some(n=>n.toLowerCase()===name.toLowerCase()))
   if(old===undefined)names.push(name)
   else names[names.indexOf(old)]=name
   for(const x of affected)x.detail=name
  }
  return
 }
 check(g==="collection"||g==="services")
 const items=d[g],i=items.findIndex((x:any)=>x.id===p.id)
 check(i>=0||(!p.id&&a==="save"))
 const item=items[i]||{id:crypto.randomUUID()}
 if(a==="delete"){check(items.length>1);items.splice(i,1);return}
 if(a==="up"||a==="down"){
  const step=a==="up"?-1:1
  let j=i+step
  while(items[j]&&g==="collection"&&items[j].detail!==item.detail)j+=step
  check(items[j]);[items[i],items[j]]=[items[j],items[i]];return
 }
 check(a==="save")
 item.name=field(p.name,80); item.detail=field(p.detail,200)
 if(g==="collection")check(d.categories.includes(item.detail))
 const file=(s:string)=>upload(Uint8Array.from(atob(s),ch=>ch.charCodeAt(0)))
 if(p.photo){item.photo=await file(p.photo);item.room=""}
 if(g==="services"){
  if(p.clear)delete item.logo
  if(p.logo)item.logo=await file(p.logo)
  if(!item.photo&&item.logo){item.photo=item.logo;delete item.logo;item.room="symbol"}
 }
 check(item.photo)
 if(i<0)items.push(item)
}
Deno.serve(async req=>{
 try{
  if(req.method==="OPTIONS")return new Response(null,{headers})
  const route=new URL(req.url).pathname.replace(/^.*?\/studio/,"")
  const post=req.method==="POST"
  if(Number(req.headers.get("content-length"))>23000000)return fail("File too large",413)
  if(post&&route==="/references"){
   const bytes=new Uint8Array(await req.arrayBuffer()),split=bytes.indexOf(10)
   check(split>0&&split<8192)
   const p=JSON.parse(new TextDecoder().decode(bytes.slice(0,split)))
   const name=field(p.name,80),phone=field(p.phone,24),notes=field(p.notes,700)
   check(/^[+0-9 ()-]+$/.test(phone)&&/^\d{7,15}$/.test(phone.replace(/\D/g,""))&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.key))
   const photo=await upload(bytes.slice(split+1),true)
   const {error}=await table("inquiries").insert({id:p.key,name,phone,notes,photo})
   if(error){
    await client.storage.from("boutique-references").remove([photo])
    if(error.code!=="23505")throw error
   }
   return reply({message:"Your design reference has been saved. Thank you!"},201)
  }
  if(post&&route==="/admin/login"){
   const password=(await req.json()).password
   if(typeof password!=="string"||password.length>128)return fail("Invalid password",403)
   const {data}=await table("admin").select("digest").eq("digest",await hash(password)).maybeSingle()
   if(!data)return fail("Incorrect password",403)
   const token=crypto.randomUUID()+crypto.randomUUID()
   const {error}=await table("sessions").insert({digest:await hash(token),expires:new Date(Date.now()+28800000).toISOString()})
   if(error)throw error
   return reply({token})
  }
  if(route!=="/catalog"||post){
   const token=req.headers.get("x-studio")
   if(!token)return fail("Sign in to continue.",401)
   const digest=await hash(token)
   const {data}=await table("sessions").select("expires").eq("digest",digest).gt("expires",new Date().toISOString()).maybeSingle()
   if(!data)return fail("Sign in to continue.",401)
   if(post&&route==="/admin/logout"){
    const {error}=await table("sessions").delete().eq("digest",digest)
    if(error)throw error
    return reply({message:"Signed out"})
   }
   if(post&&route==="/admin/remove-reference"){
    const id=(await req.json()).id
    const {data:row,error}=await table("inquiries").select("photo").eq("id",id).single()
    if(error)throw error
    const result=await client.storage.from("boutique-references").remove([row.photo])
    if(result.error)throw result.error
    const deletion=await table("inquiries").delete().eq("id",id)
    if(deletion.error)throw deletion.error
    return reply({message:"Reference deleted"})
   }
   if(!post&&route==="/admin/inbox"){
    const {data:rows,error}=await table("inquiries").select("*").order("created_at",{ascending:false})
    if(error)throw error
    if(!rows.length)return reply([])
    const {data:urls,error:e}=await client.storage.from("boutique-references").createSignedUrls(rows.map(r=>r.photo),900)
    if(e)throw e
    return reply(rows.map((r,i)=>({...r,url:urls[i].signedUrl})))
   }
   if(route!=="/admin")return fail("Unknown route",404)
  }
  const {data:row,error}=await table("catalog").select("*").eq("id",1).single()
  if(error)throw error
  if(post){
   const p=await req.json()
   if(p.version!==row.version)return fail("Catalog changed. Refresh before editing.",409)
   await change(row.content,p)
   const {data,error}=await table("catalog").update({content:row.content,version:row.version+1}).eq("id",1).eq("version",row.version).select("id")
   if(error)throw error
   if(!data.length)return fail("Refresh before editing.",409)
  }
  return reply({...row.content,version:row.version+Number(post)})
 }catch(e){
  if(e.message==="invalid")return fail("Check your details and use a JPEG, PNG or WebP up to 8 MB.")
  return fail("Unable to save or load the data. Please retry.",503)
 }
})

