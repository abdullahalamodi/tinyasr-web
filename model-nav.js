// Add future models here; each model gets a page and independent settings.
(() => {
  const nav=document.querySelector('[data-model-nav]');
  if(!nav)return;
  const active=document.body.dataset.model, base=new URL(nav.dataset.root,location.href);
  const models=[
    {id:'tinyasr',name:'TinyASR',description:'الصوت إلى نص · العربية',url:'',icon:'<path d="M4 10v4M8 7v10M12 3v18M16 7v10M20 10v4"/>'},
    {id:'whisper',name:'Whisper.cpp',description:'الصوت إلى نص · متعدد اللغات',url:'whisper/',icon:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>'},
    {id:'voca',name:'Tiny Voca',description:'النص إلى صوت · العربية',url:'tts/',icon:'<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>'},
    {id:'mixed',name:'Tiny Voca Mix',description:'النص إلى صوت · عربي وإنجليزي',url:'mixed/',icon:'<path d="M3 5h15v10H9l-5 4v-4H3zM7 9h7m-3-3v6m10-4v13l-4-3h-4"/>'}
  ];
  const items=nav.querySelector('.model-items'); if(!items)return;
  items.replaceChildren();
  for(const model of models){
    const a=document.createElement('a');a.className='model-link';a.href=new URL(model.url,base).href;
    if(model.id===active)a.setAttribute('aria-current','page');
    a.innerHTML='<span class="model-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+model.icon+'</svg></span><span><strong>'+model.name+'</strong><small>'+model.description+'</small></span>';
    items.append(a);
  }
  const toggle=nav.querySelector('button');
  toggle.addEventListener('click',()=>{const open=nav.classList.toggle('is-open');toggle.setAttribute('aria-expanded',String(open));});
})();