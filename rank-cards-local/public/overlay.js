let renderer,s;
const preview=new URLSearchParams(location.search).has('preview');
const events=new EventSource('/events');
events.addEventListener('settings',e=>{s=ChatThanks.settings(JSON.parse(e.data));if(preview)s.soundEnabled=false;renderer?.dispose();renderer=new ChatThanks.Renderer(s,document);});
events.addEventListener('hide',()=>{renderer?.dispose();if(s)renderer=new ChatThanks.Renderer(s,document);});
events.addEventListener('show',e=>{const d=JSON.parse(e.data);renderer?.dispose();renderer=new ChatThanks.Renderer(s,document);renderer.show(d.u,d.now).catch(console.error);});
