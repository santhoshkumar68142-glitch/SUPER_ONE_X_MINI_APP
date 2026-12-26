"use strict";
(() => {
  const KEY="super_one_x_settings_v2";
  const defaults=Object.freeze({notifications:false,sound:false,provider:"siftingio",timeframe:"1m",market:"forex",expirySeconds:60,minimumScore:80});
  const allowed={provider:["siftingio"],timeframe:["1m","5m","15m","30m","1h","1d"],market:["forex"],expirySeconds:[60,120,180,300,600],minimumScore:[80,85,90]};
  function sanitize(value={}){const result={...defaults};for(const key of Object.keys(allowed))if(allowed[key].includes(value[key]))result[key]=value[key];result.notifications=value.notifications===true;result.sound=value.sound===true;return result;}
  function load(){try{const raw=localStorage.getItem(KEY);return sanitize(raw?JSON.parse(raw):{});}catch{return{...defaults};}}
  let current=load();
  function save(patch){current=sanitize({...current,...patch});try{localStorage.setItem(KEY,JSON.stringify(current));}catch{}window.dispatchEvent(new CustomEvent("super-one:settings",{detail:get()}));return get();}
  function get(){return{...current};}
  window.SUPER_ONE_SETTINGS=Object.freeze({defaults,get,save,load});
})();
