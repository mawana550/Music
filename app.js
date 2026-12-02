
:root{--h:12;--c1:hsl(var(--h) 95% 58%);--c2:hsl(calc(var(--h) + 55) 95% 60%);--c3:hsl(calc(var(--h) + 150) 90% 60%);--c4:hsl(calc(var(--h) + 230) 95% 62%);--cw:150px;--fh:246px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;overflow:hidden;background:#07030a}
body{color:#fff;font:14px 'Space Grotesk',system-ui,sans-serif}
button,select,input{font:inherit;color:#fff;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.1);padding:9px 12px;min-width:0}
button{cursor:pointer;transition:background .15s,transform .15s}button:hover{background:rgba(255,255,255,.22)}button:active{transform:scale(.95)}
select option{color:#000}input{accent-color:var(--c1)}
svg{width:19px;height:19px;fill:currentColor;flex:none}svg.st{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.glass{background:rgba(20,8,16,.55);backdrop-filter:blur(22px) saturate(1.4);-webkit-backdrop-filter:blur(22px) saturate(1.4);border:1px solid rgba(255,255,255,.14)}
.pri{background:linear-gradient(135deg,var(--c1),var(--c2));border-color:transparent;font-weight:600}.pri:hover{filter:brightness(1.15)}
 
/* ---------- disco ambience behind everything ---------- */
#amb{position:fixed;inset:0;z-index:0;overflow:hidden;background:radial-gradient(120% 90% at 50% 0%,hsl(var(--h) 55% 15%),#07030a 68%)}
.b{position:absolute;border-radius:50%;filter:blur(90px);width:48vmax;height:48vmax;opacity:.36}
.b1{background:var(--c1);left:-12vmax;top:-10vmax;animation:d1 18s ease-in-out infinite alternate}
.b2{background:var(--c3);right:-14vmax;bottom:-16vmax;animation:d2 23s ease-in-out infinite alternate}
.b3{background:var(--c4);left:38%;top:28%;width:30vmax;height:30vmax;opacity:.2;animation:d3 27s ease-in-out infinite alternate}
.beam{position:absolute;top:-20%;width:24vmax;height:130vh;transform-origin:50% 0;filter:blur(26px);opacity:.2;mix-blend-mode:screen}
.beam.l{left:22%;background:linear-gradient(var(--c2),transparent 75%);animation:sw1 7s ease-in-out infinite alternate}
.beam.r{right:16%;background:linear-gradient(var(--c3),transparent 75%);animation:sw2 9s ease-in-out infinite alternate}
@keyframes d1{to{transform:translate(18vmax,12vmax)}}@keyframes d2{to{transform:translate(-16vmax,-10vmax)}}@keyframes d3{to{transform:translate(-12vmax,14vmax) scale(1.4)}}
@keyframes sw1{from{transform:rotate(-28deg)}to{transform:rotate(18deg)}}@keyframes sw2{from{transform:rotate(26deg)}to{transform:rotate(-20deg)}}
body[data-lights="0"] .beam,body[data-lights="0"] .b{display:none}
body[data-lights="1"] .beam{opacity:.09}body[data-lights="1"] .b{opacity:.2}
body.still .b,body.still .beam,body.still .ring i,body.still .halo,body.still .halo i,body.still .eq i,body.still #pcov{animation-play-state:paused}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
 
/* ---------- layout ---------- */
#app{position:fixed;inset:0;z-index:1;display:grid;grid-template-columns:340px minmax(0,1fr);gap:18px;padding:18px}
#main{display:flex;flex-direction:column;gap:14px;min-width:0;min-height:0}
#sidew{perspective:1500px;perspective-origin:100% 50%;min-height:0}
#side{height:100%;display:flex;flex-direction:column;padding:14px;border-radius:22px;transform:rotateY(17deg);transform-origin:0 50%;transition:transform .5s;box-shadow:0 0 50px -14px var(--c1),inset 1px 1px 0 rgba(255,255,255,.12)}
#side:hover{transform:rotateY(5deg)}
h3{margin:2px 0 10px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;opacity:.7}
#list{flex:1;overflow:auto;position:relative;list-style:none;margin:0;padding:0;scrollbar-width:thin}
li{display:flex;gap:6px;align-items:center;padding:6px;border-radius:12px;cursor:pointer}li:hover{background:rgba(255,255,255,.1)}li.on{background:rgba(255,255,255,.2);box-shadow:inset 3px 0 0 var(--c1)}
li img{width:48px;height:28px;object-fit:cover;border-radius:6px;flex:none}
li span{flex:1;font-size:13px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
li button{padding:4px 6px;font-size:12px;display:grid;place-items:center;background:transparent;border:0}li button:hover{background:rgba(255,255,255,.2)}li button svg{width:16px;height:16px}
.acts{display:flex;gap:2px}
 
/* ---------- the video / poster box with disco glow ---------- */
#box{position:relative;flex:1;min-height:120px;border-radius:26px}
.ring,.halo{position:absolute;overflow:hidden;pointer-events:none}
.ring{inset:-3px;border-radius:29px;background:rgba(255,255,255,.12)}
.halo{inset:-10px;border-radius:36px;filter:blur(30px);animation:beat 1.2s ease-in-out infinite}
.ring i,.halo i{position:absolute;left:50%;top:50%;width:230vmax;height:230vmax;margin:-115vmax 0 0 -115vmax;background:conic-gradient(var(--c1),transparent 16%,var(--c2) 30%,var(--c3) 48%,transparent 64%,var(--c4) 80%,var(--c1));animation:spin 7s linear infinite}
body[data-lights="0"] .halo{opacity:.2!important;animation:none}body[data-lights="1"] .halo{opacity:.5}
@keyframes spin{to{transform:rotate(360deg)}}@keyframes beat{0%,100%{opacity:.55}50%{opacity:.95}}
.inner{position:absolute;inset:0;border-radius:26px;overflow:hidden;background:#050208;isolation:isolate}
#edge{position:absolute;inset:0;pointer-events:none;z-index:3;border-radius:inherit;box-shadow:inset 0 0 70px -12px var(--c1),inset 0 0 0 1px rgba(255,255,255,.1)}
#pbg{position:absolute;left:-10%;top:-10%;width:120%;height:120%;object-fit:cover;filter:blur(48px) saturate(1.6) brightness(.55);transition:opacity .6s}
.vwrap{position:absolute;inset:0;opacity:0;transition:opacity .6s;pointer-events:none}
.vwrap>div{position:absolute;inset:0;overflow:hidden}#dB{opacity:0}
.vwrap iframe{position:absolute;left:50%;top:50%;border:0;pointer-events:none}
#box.vid .vwrap{opacity:1}#box.vid #pbg,#box.vid #poster{opacity:0;pointer-events:none}
#poster{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:56px 20px 20px;text-align:center;transition:opacity .6s}
#pcov{height:56%;max-height:420px;min-height:60px;aspect-ratio:1;border-radius:22px;overflow:hidden;background:#222;flex:none;
  box-shadow:0 0 0 1px rgba(255,255,255,.18),0 26px 70px rgba(0,0,0,.6),0 0 100px -8px var(--c1);animation:tilt 9s ease-in-out infinite alternate}
@keyframes tilt{from{transform:perspective(900px) rotateY(-9deg) rotateX(3deg)}to{transform:perspective(900px) rotateY(9deg) rotateX(-2deg)}}
.cov{position:relative;aspect-ratio:1;border-radius:inherit;overflow:hidden}
.cov img,#pcov img{width:100%;height:100%;object-fit:cover;transform:scale(1.34);display:block;pointer-events:none}
#ptitle{font-weight:700;font-size:clamp(17px,2.4vw,32px);max-width:92%;line-height:1.15;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-shadow:0 2px 24px rgba(0,0,0,.6);margin-top:6px}
#partist{opacity:.75;font-size:clamp(12px,1.3vw,16px)}
.eq{display:flex;gap:4px;height:18px;align-items:flex-end;margin-top:4px}.eq i{width:4px;height:100%;border-radius:2px;background:linear-gradient(var(--c2),var(--c1));transform-origin:bottom;animation:eq 1s ease-in-out infinite alternate}
.eq i:nth-child(2){animation-duration:.7s}.eq i:nth-child(3){animation-duration:1.3s}.eq i:nth-child(4){animation-duration:.85s}.eq i:nth-child(5){animation-duration:1.1s}
@keyframes eq{from{transform:scaleY(.2)}to{transform:scaleY(1)}}
#vtitle{position:absolute;left:0;right:0;top:0;z-index:4;padding:14px 150px 40px 18px;background:linear-gradient(rgba(0,0,0,.7),transparent);opacity:0;transition:opacity .5s;pointer-events:none}
#box.vid #vtitle{opacity:1}#vtitle b{display:block;font-size:16px}#vtitle span{opacity:.75;font-size:12px}
.boxctl{position:absolute;top:12px;right:12px;display:flex;gap:8px;z-index:6;transition:opacity .4s}
.boxctl button{display:flex;align-items:center;gap:6px;background:rgba(10,4,12,.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-radius:999px;padding:8px 12px;font-weight:600;font-size:13px}
.boxctl button.on{background:#fff;color:#2a0d12}
#toast{position:absolute;left:50%;bottom:16px;transform:translate(-50%,20px);z-index:7;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;padding:9px 12px;border-radius:18px;max-width:calc(100% - 24px);background:rgba(12,5,14,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.2);opacity:0;pointer-events:none;transition:.35s}
#toast.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}#toast button{padding:6px 11px;font-size:13px;font-weight:600;border-radius:999px;background:linear-gradient(135deg,var(--c1),var(--c2));border:0}
#fsctl{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);z-index:6;display:none;align-items:center;gap:10px;padding:8px 14px;border-radius:999px;width:min(92%,560px);transition:opacity .4s}
#box.fs #fsctl{display:flex}#fsctl .ib{flex:none}#fbar{flex:1}#ftime{font-size:12px;opacity:.8;white-space:nowrap}
#box.fs{position:fixed;inset:0;z-index:60;border-radius:0;min-height:0}#box.fs .inner{border-radius:0}#box.fs .ring,#box.fs .halo{display:none}#box.fs #poster{padding-top:20px}
#box.fs #toast{bottom:92px}#box.fs.idle{cursor:none}#box.fs.idle .boxctl,#box.fs.idle #fsctl,#box.fs.idle #vtitle{opacity:0}
 
/* ---------- 3D album carousel ---------- */
#flow{position:relative;height:var(--fh);flex:none;display:flex;flex-direction:column}
body.noflow #flow{display:none}
#fstage{position:relative;flex:1;min-height:0;perspective:1000px;perspective-origin:50% 35%;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none}
#fstage:active{cursor:grabbing}
.cv{position:absolute;left:50%;top:46%;width:var(--cw);will-change:transform;transition:transform .2s ease-out}
.cv .cov{background:#222;box-shadow:0 12px 30px rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.2);border-radius:12px;transition:box-shadow .2s}
.cv:hover .cov{box-shadow:0 15px 40px rgba(0,0,0,.8),0 0 20px rgba(255,255,255,.4);border-color:rgba(255,255,255,.6)}
.cv.now .cov{box-shadow:0 0 0 2px #fff,0 0 38px 4px var(--c1)}
.cv .pl{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.38);opacity:0;transition:opacity .2s}.cv .pl svg{width:34px;height:34px}
.cv.foc:not(.now) .pl{opacity:1}
#fcap{height:38px;flex:none;display:flex;align-items:center;justify-content:center;gap:10px;padding:0 8px}
#ftitle{font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:min(52%,520px)}
#fcap button{padding:5px 12px;font-size:12px;border-radius:999px;font-weight:600}
 
/* ---------- player dock ---------- */
#dock{flex:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) minmax(0,1fr);gap:14px;align-items:center;padding:10px 14px;border-radius:22px}
#card{display:flex;gap:12px;align-items:center;min-width:0}#art{width:54px;height:54px;border-radius:10px;object-fit:cover;background:#222;flex:none;box-shadow:0 0 22px -4px var(--c1)}
#card>div{min-width:0}#now{font-weight:700;font-size:15px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}#sub{opacity:.7;font-size:12px;min-height:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#mid{min-width:0}.tr{display:flex;justify-content:center;align-items:center;gap:10px}
.ib{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;padding:0;border:0;background:rgba(255,255,255,.08);font-size:12px;font-weight:700;flex:none}
.ib.on{background:#fff;color:#2a0d12}.ib.love.on{background:linear-gradient(135deg,var(--c1),var(--c2));color:#fff}
#pp{width:50px;height:50px;background:linear-gradient(135deg,var(--c1),var(--c2));box-shadow:0 0 26px -2px var(--c1)}#pp svg,#fpp svg{width:23px;height:23px}
.pl2{display:flex;align-items:center;gap:10px;margin-top:6px;font-size:12px;opacity:.9}.pl2 span{width:34px;text-align:center;opacity:.8}
.bar{position:relative;height:6px;border-radius:3px;background:rgba(255,255,255,.22);flex:1;cursor:pointer;touch-action:none}
.bar::before{content:'';position:absolute;inset:-10px 0}
.bar i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,var(--c2),var(--c1))}
.bar b{position:absolute;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#fff;left:0;box-shadow:0 0 12px var(--c1);transition:transform .15s}.bar:hover b{transform:scale(1.25)}
.bar u{position:absolute;top:-3px;bottom:-3px;width:2px;background:rgba(255,255,255,.7);border-radius:1px;display:none}
#tools{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px}#tools .ib{width:35px;height:35px}#tools .ib svg{width:17px;height:17px}
#tools #bDJ{width:auto;height:35px;border-radius:20px;padding:0 13px;white-space:nowrap}.sep{width:1px;background:rgba(255,255,255,.18);margin:4px 2px}
 
/* ---------- sheets ---------- */
.sheet{position:fixed;left:0;right:0;bottom:0;margin:auto;max-width:640px;max-height:82vh;overflow:auto;z-index:20;padding:16px;border-radius:22px 22px 0 0;transform:translateY(105%);transition:transform .3s}.sheet.open{transform:none}
.x{position:absolute;top:10px;right:12px;width:34px;height:34px;padding:0;border-radius:50%;display:grid;place-items:center;z-index:2}.x svg{width:16px;height:16px}
.sheet>h3:first-child{margin-top:2px}.sheet h3{margin:14px 0 8px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.row>input[type=text]{flex:1;min-width:130px}
.seg{display:flex;flex-wrap:wrap;gap:4px;background:rgba(255,255,255,.1);border-radius:999px;padding:3px;margin:0 40px 4px 0;width:fit-content}.seg button{border:0;background:none;border-radius:999px;padding:7px 14px;font-weight:600}.seg button.on{background:#fff;color:#2a0d12}
#res{max-height:46vh;overflow:auto;list-style:none;margin:0;padding:0}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.chip{border-radius:20px;padding:6px 12px;font-size:13px}.chip.on{background:#fff;color:#2a0d12;border-color:#fff;font-weight:600}
.pads{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.pads button{padding:16px 4px;font-weight:600}
label{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:14px;flex-wrap:wrap}input[type=number]{width:70px}input[type=checkbox]{width:18px;height:18px;padding:0}
details{margin-top:10px}summary{cursor:pointer;opacity:.85}small{opacity:.65;font-size:12px;line-height:1.4;display:block;margin-top:8px}
#padPanel{margin-top:12px;padding:12px;border-radius:14px;background:rgba(255,255,255,.08)}
 
/* ---------- launch screen ---------- */
#home{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(5,2,8,.62);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
#home.open{display:flex}
.hc{position:relative;width:min(640px,100%);max-height:92vh;overflow:auto;border-radius:28px;padding:24px;box-shadow:0 0 90px -20px var(--c1)}
.hc h2{margin:0;font-size:30px;font-weight:700;letter-spacing:-.02em}.hc p{margin:4px 0 14px;opacity:.7}
.resume{display:flex;gap:14px;align-items:center;padding:12px;border-radius:20px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.14)}
.resume .cov{width:76px;flex:none;border-radius:14px;box-shadow:0 0 30px -6px var(--c1)}.resume div.t{flex:1;min-width:0}.resume b{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.resume small{margin:2px 0 0}
.rc{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.hlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-top:6px}
.hl{cursor:pointer;font-size:12px}.hl .cov{border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,.5)}.hl span{display:block;margin-top:5px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
 
/* Equalizer styles */
.eq-bar{display:flex;flex-direction:column;gap:4px;margin-top:10px;}
.eq-bar label{display:flex;justify-content:space-between;align-items:center;margin:0;}
input[type=range].eq-slider{-webkit-appearance:none;width:100%;height:6px;background:rgba(255,255,255,.2);border-radius:3px;outline:none;}
input[type=range].eq-slider::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:var(--c1);cursor:pointer;}
 
/* ==========================================================
   PHONE APP SHELL
   ========================================================== */
@media(max-width:900px){
  :root{--cw:96px;--fh:100px}
 
  #app{
    display:flex;flex-direction:column;
    padding:calc(env(safe-area-inset-top) + 8px) 8px calc(env(safe-area-inset-bottom) + 8px);
    height:100dvh;
  }
 
  /* Poster Box: Top half */
  #box{
    position:fixed;
    top:calc(env(safe-area-inset-top) + 8px);
    bottom:calc(env(safe-area-inset-bottom) + 195px);
    left:8px;right:8px;border-radius:20px;
    display:flex;align-items:center;justify-content:center;
    background:transparent;z-index:1;
  }
  #box .inner{background:transparent;border-radius:20px;}
  #pbg{display:none;} 
  .ring{display:none}
  .halo{
    inset:auto;left:50%;top:50%;
    width:min(72vw,340px);height:min(72vw,340px);
    transform:translate(-50%,-50%);margin:0;border-radius:50%;filter:blur(36px);
    animation:beat 2.4s ease-in-out infinite;
  }
  .halo i{
    width:200%;height:200%;margin:-50% 0 0 -50%;
    background:conic-gradient(var(--c1),var(--c2),var(--c3),var(--c4),var(--c1));
    animation:spin 9s linear infinite;
  }
 
  #poster{padding:16px 14px 8px;gap:8px;justify-content:center;background:transparent;}
  #pcov{
    width:min(62vw,290px);height:auto;max-height:none;min-height:0;
    aspect-ratio:1;border-radius:20px;flex:none;
    box-shadow:0 0 0 1px rgba(255,255,255,.28),0 20px 60px rgba(0,0,0,.65),0 0 70px 6px var(--c1),0 0 140px 20px var(--c2);
    animation:tilt 9s ease-in-out infinite alternate;
  }
  #ptitle{font-size:15px;max-width:94%;margin-top:2px}
  #partist{font-size:11px}
  .eq{height:12px}
 
  #sidew{display:block;position:static;perspective:none;height:0}
 
  /* Bottom Controls */
  #main{
    flex:1;display:flex;flex-direction:column;justify-content:flex-end;gap:0;
    position:relative;z-index:2;
  }
 
  /* Carousel: floating above the dock */
  #flow{
    position:relative;
    height:var(--fh);flex:none;width:100%;
    margin-bottom:8px;
    z-index:5; /* Bring to front */
    background:linear-gradient(transparent, rgba(7,3,10,.9) 20%, rgba(7,3,10,.9));
    border-radius:16px;
  }
  #fstage{perspective:800px;perspective-origin:50% 50%}
  #fcap{height:20px;font-size:10px;gap:4px;background:transparent}
  #fcap button{padding:2px 6px;font-size:10px;border-radius:999px}
  #ftitle{max-width:60%;font-size:11px}
  .cv .cov{border-radius:8px}
  .cv{top:40%}
 
  /* Dock */
  #dock{
    display:flex;flex-direction:column;gap:6px;
    padding:8px 10px calc(env(safe-area-inset-bottom) + 8px);border-radius:20px;width:100%;
    box-shadow:0 -10px 40px -20px rgba(0,0,0,.7);
    background:rgba(20,8,16,.95);
    z-index:6;
  }
  #card{display:none}
  #mid{display:block;width:100%}
 
  .tr{gap:18px;justify-content:center;align-items:center}
  .ib{width:38px;height:38px}
  #pp{width:52px;height:52px;box-shadow:0 0 30px 0 var(--c1)}
  #pp svg{width:24px;height:24px}
  .ib svg{width:18px;height:18px}
 
  .pl2{margin-top:4px;font-size:10px;gap:6px}
  .pl2 span{width:24px;font-size:9px}
  .bar{height:4px}
  .bar b{width:12px;height:12px;margin:-6px 0 0 -6px}
 
  #tools{
    justify-content:flex-start;gap:6px;flex-wrap:nowrap;
    overflow-x:auto;scrollbar-width:none;padding:2px 0 0;
    -webkit-overflow-scrolling:touch;width:100%;
  }
  #tools::-webkit-scrollbar{display:none}
  #tools .ib,#tools #bDJ{width:34px;height:34px;flex:none}
  #tools .ib svg{width:15px;height:15px}
  #tools #bDJ{width:auto;padding:0 10px;font-size:11px}
  #tools .sep{display:none}
 
  #bHome{
    position:fixed;top:calc(env(safe-area-inset-top) + 12px);
    left:calc(env(safe-area-inset-left) + 12px);
    width:38px;height:38px;border-radius:50%;z-index:15;
    background:rgba(10,4,12,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
    border:1px solid rgba(255,255,255,.2);box-shadow:0 4px 18px rgba(0,0,0,.5);
    padding:0;display:grid;place-items:center;
  }
  #bSet{
    position:fixed;top:calc(env(safe-area-inset-top) + 12px);
    right:calc(env(safe-area-inset-right) + 12px);
    width:38px;height:38px;border-radius:50%;z-index:15;
    background:rgba(10,4,12,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
    border:1px solid rgba(255,255,255,.2);box-shadow:0 4px 18px rgba(0,0,0,.5);
    padding:0;display:grid;place-items:center;
  }
  #bHome svg,#bSet svg{width:18px;height:18px}
 
  .boxctl{top:calc(env(safe-area-inset-top) + 60px);right:calc(env(safe-area-inset-right) + 12px);gap:6px;flex-direction:column}
  .boxctl button{padding:6px 10px;font-size:12px;border-radius:999px}
  .boxctl button span{display:none}
 
  #side{
    position:fixed;left:0;right:0;bottom:0;margin:auto;
    max-width:640px;height:auto;max-height:76dvh;z-index:30;
    border-radius:20px 20px 0 0;transform:translateY(105%);
    transform-origin:50% 100%;transition:transform .28s cubic-bezier(.22,.9,.3,1);
    padding-bottom:calc(env(safe-area-inset-bottom) + 12px);
    box-shadow:0 -20px 60px -20px rgba(0,0,0,.8);
  }
  #side.open{transform:none}
 
  .sheet{
    max-height:80dvh;border-radius:20px 20px 0 0;
    padding-bottom:calc(env(safe-area-inset-bottom) + 16px);
  }
  .sheet::before{
    content:'';position:absolute;top:6px;left:50%;transform:translateX(-50%);
    width:38px;height:4px;border-radius:2px;background:rgba(255,255,255,.35);
  }
 
  #home{padding:0;align-items:flex-end}
  .hc{
    width:100%;max-width:100%;max-height:94dvh;border-radius:22px 22px 0 0;
    padding:20px 16px calc(env(safe-area-inset-bottom) + 20px);
  }
  .hc h2{font-size:24px}
  .hlist{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}
  .resume .cov{width:64px}
 
  #fsctl{bottom:calc(env(safe-area-inset-bottom) + 14px);width:min(94%,560px)}
  #box.fs #toast{bottom:calc(env(safe-area-inset-bottom) + 84px)}
 
  #bQ{display:grid!important}
}
 

/* --- DOWNLOAD BUTTON FEATURE (DIRECT TO USER) --- */
(function initDownloadButton() {
  const dlBtn = document.createElement('button');
  dlBtn.className = 'dl-btn';
  dlBtn.title = 'Download this file';
  dlBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
  
  const box = $('box');
  if (box) box.appendChild(dlBtn);

  let currentTargetLink = '';
  
  // Hook into setNow to know what song is currently playing
  const originalSetNow = window.setNow;
  window.setNow = function(t) {
    originalSetNow.apply(this, arguments);
    currentTargetLink = t.title; // Send the song title to the server to search
  };

  dlBtn.addEventListener('click', async () => {
    if (!currentTargetLink) return alert('No song is currently playing.');

    dlBtn.classList.add('loading');
    dlBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;

    try {
      // IMPORTANT: Put your actual Render URL here! (e.g., https://my-app.onrender.com/fetch)
      const SERVER_URL = 'https://music-ylss.onrender.com/fetch';

      const response = await fetch(SERVER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ link: currentTargetLink })
      });

      const data = await response.json();

      if (data.success && data.url) {
        // Create a temporary link to force the browser to download the file
        const a = document.createElement('a');
        a.href = data.url;
        // a.download = 'song.mp3'; // Optional: forces a specific filename
        a.target = '_blank'; // Opens in a new tab if the browser wants to play it instead
        document.body.appendChild(a);
        a.click();
        a.remove();
        
        say('Download started on your device!', [], 3000);
      } else {
        say('Error: ' + (data.error || 'Could not find link'), [], 4000);
      }
    } catch (err) {
      say('Could not reach the download server.', [], 4000);
    } finally {
      dlBtn.classList.remove('loading');
      dlBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
    }
  });
})();

/* --- MANUAL DJ MODE & LEARNING --- */
(function initManualDJ() {
  const manBtn = $('bMan');
  const djUI = $('manualDJ');
  const closeBtn = $('closeMan');
  
  let manMixStart = null;
  let activeDeck = 0; // 0 = A, 1 = B

  // 1. Open/Close Manual Mode
  manBtn.onclick = () => {
    djUI.style.display = 'flex';
    // Start playing current track on Deck A
    if (running) {
      activeDeck = 0;
      $('songA').textContent = queue[idx].title;
      $('songB').textContent = pre ? queue[pre.i].title : 'No track loaded';
      $('crossfader').value = 0;
      updateCrossfader(0);
      $('discA').classList.add('spinning');
      $('discB').classList.remove('spinning');
    }
  };

  closeBtn.onclick = () => {
    djUI.style.display = 'none';
    // Hand control back to Auto DJ logic
    vol(0, 100); // Reset deck volumes
    vol(1, 0);
  };

  // 2. Crossfader Logic (Controls volume between decks)
  function updateCrossfader(val) {
    // val is 0 to 100. 0 = Deck A max, 100 = Deck B max.
    const aVol = 100 - val;
    const bVol = val;
    
    vol(0, aVol);
    vol(1, bVol);
    
    // Opacity visual cues
    $('deckA').style.opacity = 0.5 + (aVol / 200);
    $('deckB').style.opacity = 0.5 + (bVol / 200);
  }

  $('crossfader').oninput = (e) => {
    const val = parseInt(e.target.value);
    updateCrossfader(val);
    
    // LEARNING: Record the crossfade curve
    if (!manMixStart) manMixStart = Date.now();
    const timeTaken = Date.now() - manMixStart;
    
    // Save to local storage for the brain to learn
    let mixHistory = JSON.parse(localStorage.getItem('adjManualMixHistory') || '[]');
    mixHistory.push({ type: 'crossfade', value: val, duration: timeTaken, time: Date.now() });
    if (mixHistory.length > 50) mixHistory.shift();
    localStorage.setItem('adjManualMixHistory', JSON.stringify(mixHistory));
  };
  
  // Reset timer when fader returns to 0 or 100
  $('crossfader').onchange = (e) => {
    if (e.target.value == 0 || e.target.value == 100) manMixStart = null;
  };

  // 3. Play/Pause Controls & Disc Animation
  function toggleDeck(deckIndex) {
    const disc = deckIndex === 0 ? $('discA') : $('discB');
    
    if (deckIndex === activeDeck) {
      // Pause current
      P[activeDeck].pauseVideo();
      disc.classList.add('paused');
    } else {
      // Play the other
      P[activeDeck].pauseVideo();
      activeDeck = deckIndex;
      P[activeDeck].playVideo();
      $('discA').classList.toggle('spinning', activeDeck === 0);
      $('discB').classList.toggle('spinning', activeDeck === 1);
      $('discA').classList.remove('paused');
      $('discB').classList.remove('paused');
    }
  }

  $('playA').onclick = () => toggleDeck(0);
  $('playB').onclick = () => toggleDeck(1);

  // Sync animation with player state
  setInterval(() => {
    if (djUI.style.display === 'none') return;
    try {
      const stateA = P[0].getPlayerState();
      if (stateA === 1) $('discA').classList.add('spinning');
      else $('discA').classList.remove('spinning');

      const stateB = P[1].getPlayerState();
      if (stateB === 1) $('discB').classList.add('spinning');
      else $('discB').classList.remove('spinning');
    } catch(e) {}
  }, 500);

  // 4. Track Loading
  $('loadA').onclick = () => {
    warmNext(1); // Ask system to load next track into Deck B
    setTimeout(() => {
      $('songB').textContent = queue[pre.i] ? queue[pre.i].title : 'Empty';
      $('songA').textContent = queue[idx].title;
    }, 1000);
  };
  
  $('loadB').onclick = () => {
    // In a real app, this would be a track browser. Here we just swap the existing players.
    const temp = idx;
    idx = pre ? pre.i : idx;
    pre = { i: temp, inn: 1-active };
    $('songA').textContent = queue[idx].title;
    $('songB').textContent = queue[pre.i].title;
    hardStart(); // Reload the decks with new tracks
  };

  // 5. Master Volume
  $('masterVol').oninput = (e) => {
    const v = parseInt(e.target.value);
    // Apply to both decks proportionally to crossfader
    const crossVal = parseInt($('crossfader').value);
    vol(0, (100 - crossVal) * (v / 100));
    vol(1, crossVal * (v / 100));
  };

  // 6. The "Record Mix" / Learning Button
  $('recordMix').onclick = () => {
    let history = JSON.parse(localStorage.getItem('adjManualMixHistory') || '[]');
    
    if (history.length < 5) {
      say('Move the crossfader back and forth to teach the DJ!', [], 4000);
      return;
    }

    // Analyze the user's manual mixing style
    let totalTime = 0;
    history.forEach(h => totalTime += h.duration);
    const avgCrossfadeTime = Math.round((totalTime / history.length) / 1000);

    // Save as a "Learned Preference" for the Auto DJ
    const T = LS.get('adj_taste', { sw: 0, sb: 0, sz: 0, se: 0 });
    T.sw = avgCrossfadeTime; // Save our learned crossfade speed
    LS.set('adj_taste', T);

    say(`DJ Learned! Your average crossfade is ${avgCrossfadeTime} seconds.`, [], 5000);
    localStorage.removeItem('adjManualMixHistory'); // Clear session
  };
})();
