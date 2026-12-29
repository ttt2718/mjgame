// Local cue for devices without an installed Japanese speech voice.
// A tapped onset, sustained /i/, closure, /tɕ/ burst and short /i/.
export function callBuffer(ctx){
 const sr=24000,b=ctx.createBuffer(1,Math.round(sr*.74),sr),x=b.getChannelData(0)
 let phase=0
 const bell=z=>Math.exp(-z*z/2)
 for(let i=0;i<x.length;i++){
  const t=i/sr,last=t>.49,u=last?(t-.49)/.23:t/.36
  if(u>=0&&u<1){
   const onset=last?0:Math.max(0,1-t/.073)
   const f0=last?292-96*u:242+85*Math.sin(2.6*u)-10*u
   phase+=2*Math.PI*f0/sr
   let y=0
   for(let h=1;h<=24;h++){
    const f=h*f0
    const a=bell((f-345-onset*145)/125)+.4*bell((f-2680+onset*1020)/210)+.24*bell((f-3260+onset*800)/190)+.07*bell((f-4380)/280)
    y+=a*Math.sin(phase*h+.7*h*h)/Math.sqrt(h)
   }
   x[i]=.8*Math.tanh(1.7*y)*Math.min(1,u*14,(1-u)*9)*(last?.84:1-.93*bell((t-.036)/.009))
  }
  if(t>.405&&t<.536){
   const n=t-.405
   x[i]+=(Math.random()-.5)*(.92*bell((n-.01)/.008)+.62*bell((n-.05)/.033))
  }
 }
 return b
}
export function readyCue(ctx,out){
 for(const [offset,hz] of [[0,880],[.113,1320]]){
  const tone=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+offset
  tone.frequency.value=hz
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(.17,t+.008)
  gain.gain.exponentialRampToValueAtTime(.0001,t+.22)
  tone.connect(gain);gain.connect(out);tone.start(t);tone.stop(t+.23)
 }
}
