import {t,lang} from "./content"
import {arrow, pointer} from "./marks"
import type {Destination} from "../shared/pingo"
import "./proofs.css"

const reduced = matchMedia("(prefers-reduced-motion: reduce)")
const again=t("Replay","Repetir")
const key=(label:string,cls="run")=>`<button type="button" class="${cls}">${label} ${arrow()}</button>`
const option=(label:string,on=false)=>`<label class="mode"><input type="checkbox" ${on?"checked":""}><span>${label}</span></label>`
const status='<p class="state" role="status"></p>'
const amount=(n:number)=>n.toFixed(2).replace(".",lang==="pt"?",":".")

// One clock per mounted proof. Pointer flight and the model stop together when
// hidden. A manual action replaces its pending automatic counterpart.
type Tick=(ms:number)=>boolean
class Scene {
  root: HTMLElement
  actor=document.createElement("div")
  private visible=false
  private frame=0
  private previous=0
  private elapsed=0
  private tick?:Tick
  private observer: IntersectionObserver
  private events = new AbortController()
  constructor(root:HTMLElement) {
    this.root=root
    this.actor.className="actor"
    this.actor.setAttribute("aria-hidden","true")
    this.actor.innerHTML=`<svg viewBox="0 0 40 42"><path d="${pointer}"/></svg><span>Pingo</span>`
    document.body.append(this.actor)
    this.observer=new IntersectionObserver(([entry])=>{this.visible=entry.isIntersecting;this.sync()})
    this.observer.observe(root)
    document.addEventListener("visibilitychange",this.sync,{signal:this.events.signal})
    reduced.addEventListener("change",this.sync,{signal:this.events.signal})
  }
  find<T extends HTMLElement=HTMLElement>(selector:string){return this.root.querySelector<T>(selector)!}
  report(text:string){
    const line=this.find(".state")
    if(line.textContent!==text)line.textContent=text
  }
  private sync=()=>{
    cancelAnimationFrame(this.frame)
    this.previous=performance.now()
    if(!document.hidden && this.visible && this.tick)this.frame=requestAnimationFrame(this.step)
  }
  private step=(now:number)=>{
    this.elapsed+=Math.max(0,now-this.previous)
    this.previous=now
    const done=this.tick?.(reduced.matches ? Infinity : this.elapsed)
    if(done)this.rest()
    else if(this.tick)this.frame=requestAnimationFrame(this.step)
  }
  rest(){
    this.tick=undefined
    cancelAnimationFrame(this.frame)
    this.actor.removeAttribute("style")
    document.body.classList.remove("operating")
    this.root.querySelector(".pressed")?.classList.remove("pressed")
  }
  point(el:HTMLElement,progress=1,fx=.82,fy=.8){
    if(reduced.matches)return
    const start=document.querySelector("#tag")!.getBoundingClientRect()
    const end=el.getBoundingClientRect()
    const f=progress*progress*(3-2*progress)
    const x=start.left+(end.left+end.width*fx-start.left)*f
    const y=start.top+(end.top+end.height*fy-start.top)*f-50*Math.sin(f*Math.PI)
    this.actor.style.transform=`translate(${x+scrollX}px,${y+scrollY}px)`
    this.actor.style.opacity="1"
    this.actor.classList.toggle("flip",x>innerWidth-86)
    document.body.classList.add("operating")
  }
  play(target:HTMLElement,auto:boolean,run:Tick){
    this.rest()
    this.root.dataset.phase=auto?"before":"during"
    this.elapsed=0
    this.tick=ms=>{
      if(auto && ms<860){
        if(ms>180)this.point(target,Math.min(1,(ms-180)/530))
        if(ms>710)target.classList.add("pressed")
        return false
      }
      target.classList.remove("pressed")
      this.root.dataset.phase="during"
      const done=run(ms-(auto?860:0))
      if(done)this.root.dataset.phase="after"
      return done
    }
    this.sync()
  }
  dispose(){
    this.rest()
    this.events.abort()
    this.observer.disconnect()
    this.actor.remove()
  }
}

function shop(s:Scene,fixed:boolean){
  const buy=t("Buy $40","Comprar US$ 40")
  const check=t("Check","Conferir")
  const paid=t("Already paid","Já pago")
  s.root.innerHTML=`<div class="checkout">
    ${key(buy)}
    <svg class="fork" viewBox="0 0 90 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 55 C55 55 35 6 90 6 M0 55 C55 55 35 104 90 104" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    <div class="ledger"><span></span><span></span></div><strong class="total"></strong>
    </div><div class="row">${option(t("Look and mark in one step","Conferir e marcar num passo só"),fixed)}${status}</div>`
  const mode=s.find<HTMLInputElement>(".mode input")
  const btn=s.find("button")
  const [one,two]=s.root.querySelectorAll<HTMLSpanElement>(".ledger span")
  const total=s.find(".total")
  function run(auto=false){
    one.textContent=two.textContent=check
    total.textContent="$0"
    s.report(t("One order","Um pedido"))
    const atomic=mode.checked
    s.play(btn,auto,ms=>{
      const first=ms>=420,second=ms>=860
      one.textContent=first?"−$40":t("Unpaid","Em aberto")
      two.textContent=second ? atomic?paid:"−$40" : atomic?t("Waiting","Na fila"):t("Unpaid","Em aberto")
      two.classList.toggle("double",!atomic&&second)
      total.textContent=second&&!atomic?"$80":first?"$40":"$0"
      s.report(second ? atomic?t("One charge","Uma cobrança"):t("Two charges","Duas cobranças"):t("Two requests","Dois pedidos"))
      return second
    })
  }
  btn.onclick=()=>run()
  mode.onchange=()=>run()
  run(true)
}

function voice(s:Scene){
  const fields=[t("Title","Título"),t("Issue","Edição"),t("Price","Preço")]
  const values=["Pingo","7",t("$40","US$ 40")]
  const tokens=[t("Add ","Cadastre "),values[0],t(", issue ",", edição "),t("seven","sete"),t(", for ",", por "),t("forty dollars.","quarenta dólares.")]
  s.root.innerHTML=`<div class="speech"><button type="button" class="speak" aria-label="${t("Play example","Reproduzir exemplo")}">${Array.from({length:11},(_,i)=>`<i style="--i:${i};height:${[22,53,79,51,97,64,37,82,69,40,20][i]}%"></i>`).join("")}</button>
    <p>“${tokens.map(v=>`<span>${v}</span>`).join("")}”</p></div>
    <div class="stock">${fields.map((name,i)=>`<label>${name}<input maxlength="32" autocomplete="off" placeholder="…" name="stock-${i}"></label>`).join("")}</div>
    <div class="row">${key(again)}${status}${key(t("Save","Salvar"),"save")}</div>`
  const inputs=[...s.root.querySelectorAll("input")]
  const words=[...s.root.querySelectorAll(".speech span")]
  const save=s.find<HTMLButtonElement>(".save")
  const mic=s.find(".speak")
  const changed=new Set<number>()
  inputs.forEach((field,i)=>field.oninput=()=>{changed.add(i);save.disabled=inputs.some(el=>!el.value)})
  function play(auto=false){
    changed.clear()
    inputs.forEach(el=>{el.value=""})
    save.disabled=true
    s.report(t("Voice example","Exemplo de voz"))
    s.play(mic,auto,ms=>{
      const n=Math.min(3,Math.floor(ms/760))
      words.forEach((word,i)=>word.classList.toggle("spoken",i<=Math.floor(ms/380)))
      inputs.forEach((field,i)=>{
        if(!changed.has(i) && document.activeElement!==field){
          const count=Math.max(0,Math.ceil((ms-i*760-140)/530*values[i].length))
          field.value=values[i].slice(0,count)
        }
      })
      if(n<3)s.point(inputs[n],1,.83,.6)
      if(n===3){
        save.disabled=inputs.some(el=>!el.value)
        s.report(save.disabled?t("Fill all fields","Preencha os campos"):t("Save this issue?","Salvar edição?"))
      }
      return n===3
    })
  }
  s.find(".run").onclick=mic.onclick=()=>play()
  save.onclick=()=>{s.rest();s.report(t("Saved in this model","Salvo só no modelo"));save.disabled=true}
  play(true)
}

function agents(s:Scene){
  const yours=t("Your keyboard","Seu teclado")
  s.root.innerHTML=`<div class="duet"><label><span>${yours}</span><input class="yours" maxlength="100" autocomplete="off" placeholder="${t("Type here","Digite aqui")}"></label>
    <label><span>Pingo</span><input class="theirs" readonly placeholder="…" aria-label="${t("Pingo’s text","Texto do Pingo")}"></label></div>
    <div class="row">${option(t("Separate cursors","Cursores separados"),true)}${key(again)}</div>${status}`
  const yoursField=s.find<HTMLInputElement>(".yours")
  const theirs=s.find<HTMLInputElement>(".theirs")
  const mode=s.find<HTMLInputElement>(".mode input")
  const phrase=t("Still typing? So am I.","Digitando? Eu também.")
  let typing=false
  let armed=false
  function play(auto=false){
    typing=true
    theirs.value=""
    s.report(mode.checked?t("Type while I write.","Digite enquanto eu escrevo."):t("Type to let me take focus once.","Digite para eu pegar o foco uma vez."))
    s.play(theirs,auto,ms=>{
      const count=Math.min(phrase.length,Math.floor(ms/165)+1)
      theirs.value=phrase.slice(0,count)
      s.point(theirs,1,.87,.84)
      typing=count<phrase.length
      if(!typing && mode.checked)s.report(t("My clicks left your keyboard alone.","Cliquei sem mexer no seu teclado."))
      return !typing
    })
  }
  // Deliberately opt-in and single shot. Never intercept Tab, Escape or keys
  // outside the example, and never focus the second field on an automatic run.
  yoursField.oninput=event=>{
    if((event as InputEvent).isComposing)return
    if(!typing)play()
    if(!mode.checked && armed && document.activeElement===yoursField){
      armed=false
      theirs.focus({preventScroll:true})
      s.report(t("I took focus. Shift+Tab goes back.","Peguei o foco. Shift+Tab volta."))
    }
  }
  mode.onchange=()=>{armed=!mode.checked;play()}
  s.find(".run").onclick=()=>{armed=!mode.checked;play()}
  play(true)
}

function auction(s:Scene){
  const labels=[t("Shared queue","Fila única"),t("Two queues","Duas filas")]
  s.root.innerHTML=`<div class="races">${labels.map((label,i)=>`<div class="lane"><span>${label}</span><div class="rail">${Array.from({length:23},()=>"<i></i>").join("")}<b></b></div><strong>${amount([21.6,.69][i])} s</strong></div>`).join("")}</div>
    <div class="row">${key(t("Bid","Dar lance"))}${status}${key(t("Skip wait","Pular espera"),"skip-wait")}</div>`
  const [shared,split]=s.root.querySelectorAll<HTMLElement>(".lane")
  const skip=s.find<HTMLButtonElement>(".skip-wait")
  const bid=s.find(".run")
  let fast=false
  function run(auto=false,skipFirst=false){
    fast=skipFirst
    skip.disabled=false
    shared.style.setProperty("--progress","0%")
    split.style.setProperty("--progress","0%")
    s.report(t("Median reply times","Medianas de resposta"))
    s.play(bid,auto,ms=>{
      const elapsed=ms+(skipFirst?21600:0)
      const finished=elapsed>=22290
      const second=elapsed>=21600
      if(second&&!fast){fast=true;skip.disabled=true}
      shared.style.setProperty("--progress",Math.min(100,100*elapsed/21600)+"%")
      split.style.setProperty("--progress",Math.max(0,Math.min(100,100*(elapsed-21600)/690))+"%")
      shared.classList.toggle("done",second)
      split.classList.toggle("done",finished)
      skip.disabled=second
      if(finished)s.report(t("Both bids answered","Dois lances respondidos"))
      else if(second)s.report(t("Second bid sent","Segundo lance enviado"))
      else {
        const remaining=Math.ceil((21600-elapsed)/1000)
        s.report(t(remaining+" s left","Faltam "+remaining+" s"))
      }
      return finished
    })
  }
  bid.onclick=()=>run()
  skip.onclick=()=>run(false,true)
  run(true)
}

function monitor(s:Scene){
  s.root.innerHTML=`<div class="screen"><div class="track"><button type="button" class="window" aria-label="${t("Move window with arrows or drag","Mova a janela com as setas ou arraste")}"><span></span></button></div><div class="load"><strong>114%</strong><span>${t("of one CPU core","de um núcleo da CPU")}</span></div></div>
  <div class="row">${option(t("Hardware JPEG","JPEG por hardware"))}${key(again)}</div>${status}`
  const windowButton=s.find(".window")
  const track=s.find(".track")
  const mode=s.find<HTMLInputElement>(".mode input")
  const load=s.find(".load strong")
  let x=.02,y=.36,drag=false
  const move=(left:number,top:number)=>{
    x=Math.min(1,Math.max(0,left));y=Math.min(1,Math.max(0,top))
    windowButton.style.left=x*(track.clientWidth-windowButton.offsetWidth)+"px"
    windowButton.style.top=y*(track.clientHeight-windowButton.offsetHeight)+"px"
    load.textContent=mode.checked?8+Math.round(x*3)+"%":"114%"
  }
  const hint=t("Drag the window or use the arrow keys.","Arraste a janela ou use as setas.")
  function play(auto=false){
    mode.checked=false
    s.report(hint)
    s.play(windowButton,auto,ms=>{
      const second=ms>=1330
      mode.checked=second
      const p=Math.min(1,second?(ms-1330)/1300:ms/1330)
      move(second?1-p*.74:p,.5+.44*Math.sin(p*Math.PI*2))
      s.point(windowButton,1,.58,.43)
      return ms>=2630
    })
  }
  function manual(){s.rest();s.root.dataset.phase="manual";s.report(hint)}
  mode.onchange=()=>{manual();move(x,y)}
  windowButton.onpointerdown=e=>{
    manual();drag=true
    const r=windowButton.getBoundingClientRect()
    const ax=e.clientX-r.x,ay=e.clientY-r.y
    windowButton.setPointerCapture(e.pointerId)
    windowButton.onpointermove=event=>{
      if(!drag)return
      const area=track.getBoundingClientRect()
      move((event.clientX-area.x-ax)/(track.clientWidth-windowButton.offsetWidth),(event.clientY-area.y-ay)/(track.clientHeight-windowButton.offsetHeight))
    }
  }
  windowButton.onlostpointercapture=()=>{drag=false}
  windowButton.onkeydown=e=>{
    if(!["ArrowUp","ArrowDown","ArrowRight","ArrowLeft"].includes(e.key))return
    e.preventDefault();manual()
    move(x+(e.key==="ArrowRight"?.14:e.key==="ArrowLeft"?-.14:0),y+(e.key==="ArrowDown"?.2:e.key==="ArrowUp"?-.2:0))
  }
  windowButton.onclick=e=>{if(e.detail===0){manual();move(x>.5?.02:.97,y)}}
  s.find(".run").onclick=()=>play()
  move(x,y)
  play(true)
}
export function mount(root:HTMLElement,id:Destination){
  const s=new Scene(root)
  switch(id){
    case "fix":case "refund": shop(s,id==="fix");break
    case "divein":voice(s);break
    case "agents":agents(s);break
    case "latency":auction(s);break
    case "monitor":monitor(s);break
  }
  return ()=>s.dispose()
}
