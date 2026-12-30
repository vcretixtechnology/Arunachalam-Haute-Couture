const $=q=>document.querySelector(q);
const groups={collection:"Collection",services:"Services",inbox:"References"};
let group="collection",data,timer,category="Gowns";
function notice(text){
  $("output").hidden=false;$("output").textContent=text;
  clearTimeout(timer);timer=setTimeout(()=>$("output").hidden=true,4000);
}
function signedOut(){
  $("dialog").close();$("main").hidden=$("#exit").hidden=true;$("#login").hidden=false;
  $("section").replaceChildren();data=null;
}
async function api(route="",body){
  const headers={"Content-Type":"application/json"};
  const token=sessionStorage.getItem("studio");
  if(token)headers["x-studio"]=token;
  if(body && !route)body.version=data.version;
  const r=await fetch("https://qtwjszcmlwbetgabxxnu.supabase.co/functions/v1/studio/admin"+route,{headers,method:body?"POST":"GET",body:JSON.stringify(body)});
  const result=await r.json();
  if(result.token)sessionStorage.setItem("studio",result.token);
  if(r.status===401||route==="/logout"){sessionStorage.removeItem("studio");signedOut()}
  if(!r.ok)throw Error(result.message);
  return result;
}
async function start(){
  try{data=await api();$("#login").hidden=true;$("main").hidden=$("#exit").hidden=false;render()}
  catch(e){signedOut();if(e.message!=="Sign in to continue.")notice(e.message)}
}
$("#login").onsubmit=async e=>{
  e.preventDefault();
  try{await api("/login",{password:e.target.password.value});e.target.reset();start()}catch(e){notice(e.message)}
};
$("#exit").onclick=async()=>{await api("/logout",{});signedOut()};
function node(parent,tag,text){
  const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el;
}
function button(parent,text,fn){
  const b=node(parent,"button",text);b.type="button";b.onclick=fn;return b;
}
function url(id){
  if(id.startsWith("https://"))return id;
  return "/Arunachalam-Haute-Couture/images/"+(data.images.find(i=>i.id===id)?.photo||id)+".webp";
}
for(const key in groups)button($("nav"),groups[key],()=>{group=key;render()});
function categoryEditor(old){
  const form=$("#categoryForm"), input=form.querySelector("input");
  form.hidden=false;input.value=old||"";input.focus();input.select();
  form.onsubmit=async event=>{
    event.preventDefault();
    const name=input.value.trim().replace(/\s+/g," ");
    if(!name || [...data.categories.filter(n=>n!==old),"All pieces","Featured pieces"].some(n=>n.toLowerCase()===name.toLowerCase())){
      return notice("Choose a different category name.");
    }
    try{await save({group:"categories",name,old,action:"save"})}catch(e){notice(e.message)}
  };
}
$("#create").onclick=()=>categoryEditor();
$("#rename").onclick=()=>categoryEditor(category);
$("#cancel").onclick=()=>$("#categoryForm").hidden=true;
$("#remove").onclick=()=>{
  if(data.categories.length===1)return notice("Create another category first so your designs have somewhere to go.");
  $("#categoryForm").hidden=true;
  const old=category, count=data.collection.filter(i=>i.detail===old).length;
  const fields=$("#fields"),error=$("[role=alert]");
  fields.replaceChildren();error.textContent="";
  $("h2").textContent="Delete "+old+"?";
  const submit=$("#editor .primary");
  submit.textContent=count?"Move designs and delete category":"Delete category";
  let select;
  if(count){
    node(fields,"p","Your designs and photos will be kept. Choose their new category.");
    select=node(node(fields,"label","Move "+count+(count===1?" design":" designs")+" to"),"select");
    select.required=true;
    node(select,"option","Choose a category").value="";
    for(const name of data.categories)if(name!==old)node(select,"option",name);
  }else node(fields,"p","This category is empty. No designs will be removed.");
  $("#editor").onsubmit=async e=>{
    e.preventDefault();submit.disabled=true;
    try{
      await save({group:"categories",old,action:"delete",target:select?.value});
      $("dialog").close();
    }catch(e){error.textContent=e.message}finally{submit.disabled=false}
  };
  $("dialog").showModal();
};
async function save(payload){
  data=await api("",payload);
  if(payload.group==="categories")category=payload.name||payload.target||data.categories[0];
  if(payload.group==="collection" && payload.detail)category=payload.detail;
  render();notice("Website updated");
}
async function render(){
  const inbox=group==="inbox", collection=group==="collection";
  $("main h1").textContent=groups[group];
  document.querySelectorAll("nav button").forEach(b=>b.setAttribute("aria-pressed",b.textContent===groups[group]));
  $("#add").hidden=inbox;$("#add").textContent=group==="collection"?"+ Add design":"+ Add service";
  $("#categories").hidden=!collection;
  $("#categoryForm").hidden=true;
  if(collection){
    if(!data.categories.includes(category))category=data.categories[0];
    const choices=$("#choices");choices.replaceChildren();
    for(const name of data.categories){
      const count=data.collection.filter(i=>i.detail===name).length;
      const chip=button(choices,name+" ("+count+")",()=>{category=name;render()});
      chip.setAttribute("aria-pressed",name===category);
    }
  }
  const grid=$("section");grid.replaceChildren();
  let items;
  try{items=inbox?await api("/inbox"):data[group]}catch(e){notice(e.message);return}
  if(inbox&&group!=="inbox")return;
  if(collection){
    items=items.filter(item=>item.detail===category);
    $("#remove").textContent="Delete category";
  }
  if(!items.length)node(grid,"p",collection?"Add a design to show this category on the website.":"No customer references yet.");
  for(const [i,item] of items.entries()){
    const a=node(grid,"article"),fig=node(a,"figure"),img=node(fig,"img");
    img.loading="lazy";img.alt=item.name;img.src=inbox?item.url:url(item.photo);
    if(item.logo)node(fig,"img").src=url(item.logo);
    node(a,"h3",item.name);
    if(inbox){
      node(a,"a",item.phone).href="tel:"+item.phone;
      node(a,"p",item.notes);node(a,"small",item.created_at+" UTC");
      node(a,"a","Open image ↗").href=img.src;a.lastChild.target="_blank";continue;
    }
    node(a,"p",item.detail||item.id);
    const actions=node(a,"div");actions.className="actions";
    button(actions,"Edit",()=>edit(item));
    for(const [text,action] of [["↑","up"],["↓","down"],["Remove","delete"]]){
      const b=button(actions,text,async()=>{
        if(action==="delete"&&!confirm("Remove "+item.name+" from the website?"))return;
        try{await save({group,id:item.id,action})}catch(e){notice(e.message)}
      });
      b.setAttribute("aria-label",action+" "+item.name);
      b.disabled=(action==="up"&&i===0)||(action==="down"&&i===items.length-1)||(action==="delete"&&data[group].length===1);
    }
  }
}
$("#add").onclick=()=>edit({});
$("#close").onclick=()=>$("dialog").close();
function encode(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);
    reader.onerror=()=>reject(Error("Cannot read image."));reader.readAsDataURL(file);
  });
}
function edit(item){
  $("#editor .primary").textContent="Save changes";
  const fields=$("#fields"),form=$("#editor"),error=$("[role=alert]");
  fields.replaceChildren();error.textContent="";
  $("h2").textContent=(item.id?"Edit ":"Add ")+({collection:"design",services:"service",})[group];
  function field(key,title,type="text"){
    const label=node(fields,"label",title),input=node(label,type==="select"?"select":"input");
    input.name=key;
    if(type==="select"){
      for(const name of data.categories)node(input,"option",name);
      input.value=item.detail||category;
    }else{
      input.type=type;
      if(type==="file"){
        input.accept="image/png,image/jpeg,image/webp";
        const img=node(label,"img");img.hidden=!item[key];
        if(item[key])img.src=url(item[key]);
        input.onchange=()=>{
          const file=input.files[0];if(!file)return;
          if(file.size>8388608){input.value="";error.textContent="Choose an image up to 8 MB.";return}
          error.textContent="";img.hidden=false;img.src=URL.createObjectURL(file);img.onload=()=>URL.revokeObjectURL(img.src);
        };
      }else if(type==="text"){
        input.value=item[key]||"";input.required=true;input.maxLength=key==="name"?80:200;
      }
    }
    return input;
  }
  field("name","Name");
  if(group==="collection")field("detail","Category","select");
  else if(group==="services"||item.occasion)field("detail",item.occasion?"Fabric and details":"Description");
  if(item.occasion)field("occasion","Occasions");
  node(fields,"p","JPEG, PNG or WebP · Up to 8 MB each"+(item.occasion?" · Transparent cutout required":""));
  field("photo",item.occasion?"Mannequin cutout":group==="services"?"Service photo (or use a logo alone)":"Image","file").required=!item.id&&group==="collection";
  if(group==="services"){
    field("logo","Service logo","file");
    if(item.logo)field("clear","Remove logo ","checkbox");
  }
  form.onsubmit=async e=>{
    e.preventDefault();const submit=form.querySelector(".primary");submit.disabled=true;
    try{
      const payload={group,action:"save",id:item.id};
      for(const [key,value] of new FormData(form)){
        if(value instanceof File){if(value.size)payload[key]=await encode(value)}
        else payload[key]=value;
      }
      if(!item.id&&!payload.photo&&!payload.logo)throw Error("Choose a photo or logo.");
      await save(payload);$("dialog").close();
    }catch(e){error.textContent=e.message}finally{submit.disabled=false}
  };
  $("dialog").showModal();
}
start();
