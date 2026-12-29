(() => {
  if(!('serviceWorker' in navigator))return;
  const btn=document.getElementById('updateApp');
  let registration, reloading=false;
  async function register(){
    try{
      registration=await navigator.serviceWorker.register('./sw.js');
      const available=()=>{if(registration.waiting&&navigator.serviceWorker.controller)btn.hidden=false};
      available();
      registration.addEventListener('updatefound',()=>{const w=registration.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed')available()})});
      btn.onclick=()=>{if(!registration.waiting)return;if(!confirm('Az új változat betöltése előtt mentsük az írásodat?'))return;leave(()=>{reloading=true;registration.waiting.postMessage('ACTIVATE')})};
      navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading)location.reload()});
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')registration.update().catch(()=>{})});
    }catch(err){console.warn('PWA telepítés:',err)}
  }
  register();
})();
