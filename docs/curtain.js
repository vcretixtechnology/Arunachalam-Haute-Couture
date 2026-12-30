(() => {
  const stage = document.querySelector("#curtain");
  if (stage.hidden) return stage.remove();
  const controls = new AbortController();
  const options = {signal:controls.signal,passive:true};
  function finish(){
    controls.abort();
    window.openStudio();
  }
  for(const event of ["keydown","wheel","pointerdown","pagehide"]) {
    window.addEventListener(event,finish,options);
  }
  stage.addEventListener("animationend",event=>{
    if(["partSilk","fadeSilk"].includes(event.animationName)) finish();
  },options);
  function begin(){
    if(!document.hidden) stage.classList.add("playing");
  }
  const fabric = new Image();
  fabric.src="/Arunachalam-Haute-Couture/images/silk.webp";
  Promise.race([Promise.allSettled([fabric.decode(),stage.querySelector("img").decode()]),new Promise(done=>setTimeout(done,1800))]).then(()=>{
    document.addEventListener("visibilitychange",begin,options);
    begin();
  });
})();
