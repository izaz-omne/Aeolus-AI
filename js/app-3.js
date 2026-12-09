
(function(){
  if(window.__brokenImgHandler)return;
  window.__brokenImgHandler=true;
  var MAX=5,DELAYS=[2000,4000,8000,16000,32000];
  var TOKEN=/^__(?:IMG|EMBED)_[a-zA-Z0-9_-]+__/;
  var SENTINEL=new RegExp('^/api/published/[^/]+/(?:assets|embeds)/[^/?#]*-missing(?:[?#]|$)');
  var NOISE=/^[\s\u2018\u2019\u201c\u201d]+|[\s\u2018\u2019\u201c\u201d]+$/g;
  function canSrcEverResolve(src){
    var bare=src.replace(NOISE,'');
    return !TOKEN.test(bare)&&!SENTINEL.test(bare);
  }
  document.addEventListener('error',function(e){
    var img=e.target;
    if(!img||img.tagName!=='IMG')return;
    var liveSrc=img.getAttribute('src');
    var src=img.dataset.haOriginalSrc||liveSrc;
    if(!src)return;
    if(img.dataset.haOriginalSrc&&liveSrc&&liveSrc!==img.dataset.haOriginalSrc&&liveSrc.indexOf('_r=')<0){src=liveSrc;img.dataset.haOriginalSrc=src;img.dataset.haRetryCount='0'}
    else if(!img.dataset.haOriginalSrc){img.dataset.haOriginalSrc=src}
    var attempt=canSrcEverResolve(src)?parseInt(img.dataset.haRetryCount||'0',10):MAX;
    if(img.dataset.haPhId){var old=document.getElementById(img.dataset.haPhId);if(old)old.remove()}
    var ph=document.createElement('div');
    ph.className='ha-img-placeholder'+(attempt>=MAX?' ha-failed':'');
    ph.id='ha-ph-'+Math.random().toString(36).slice(2,9);
    var w=img.getAttribute('width');var h=img.getAttribute('height');
    if(w)ph.style.width=w+(isNaN(Number(w))?'':'px');
    else if(img.style.width)ph.style.width=img.style.width;
    else if(img.width>1)ph.style.width=img.width+'px';
    if(h)ph.style.height=h+(isNaN(Number(h))?'':'px');
    else if(img.style.height)ph.style.height=img.style.height;
    else if(img.height>1)ph.style.height=img.height+'px';
    ph.textContent=attempt>=MAX?'Image unavailable':'Loading image\u2026';
    img.dataset.haPhId=ph.id;
    if(img.dataset.haOrigDisplay==null)img.dataset.haOrigDisplay=img.style.display||'';
    img.style.display='none';
    img.insertAdjacentElement('afterend',ph);
    if(attempt<MAX){
      img.dataset.haRetryCount=String(attempt+1);
      setTimeout(function(){
        if(!img.isConnected)return;
        if(img.dataset.haOriginalSrc!==src)return;
        if(img.complete&&img.naturalWidth>0)return;
        var curSrc=img.getAttribute('src');
        if(curSrc&&curSrc.indexOf(src)!==0)return;
        var fresh=src+(src.indexOf('?')>=0?'&':'?')+'_r='+(attempt+1)+'_'+Date.now();
        img.src=fresh;
      },DELAYS[attempt]);
    }
  },true);
  document.addEventListener('load',function(e){
    var img=e.target;
    if(!img||img.tagName!=='IMG')return;
    if(img.dataset.haPhId){
      var ph=document.getElementById(img.dataset.haPhId);
      if(ph)ph.remove();
      delete img.dataset.haPhId;
      img.style.display=img.dataset.haOrigDisplay||'';
      delete img.dataset.haOrigDisplay;
      delete img.dataset.haOriginalSrc;
      delete img.dataset.haRetryCount;
    }
  },true);
})();
