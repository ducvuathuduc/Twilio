// Local 8 kHz activity heuristic for background energy and suspected rumble.
// It cannot identify the speaker or separate two voices on a single track.
const pcm=Int16Array.from({length:256},(_,value)=>{
  const b=(~value)&255
  const magnitude=((132+8*(b&15))<<((b>>4)&7))-132
  return b&128?-magnitude:magnitude
})
const onsetSamples=3*160
const rumbleHoldSamples=2*160
const stableRumbleSamples=5*160

export function activityDetector(){
  let floor=0
  let rumble=0,clearSamples=0
  let rumbleEnergy=0,rumbleSamples=0, riseSamples=0
  const lagged=new Int16Array(8)
  function playbackHint(active,slowFrame,samples,energy){
    const stable=rumbleSamples>=stableRumbleSamples
    // A trough in the rumble can look speech-like as the spectrum changes.
    // Ignore those troughs, but allow a sustained rise even for low voices.
    const rise=stable && energy>rumbleEnergy*1.5**2
    riseSamples=active && rise ? riseSamples+samples : 0
    if(!active){
      rumble=Math.max(0,rumble-samples)
      clearSamples=0
    }else if(slowFrame && !rise){
      rumbleEnergy=rumbleSamples ? .94*rumbleEnergy+.06*energy : energy
      rumbleSamples=Math.min(stableRumbleSamples,rumbleSamples+samples)
      rumble=rumbleHoldSamples
      clearSamples=0
    }else if(rumble){
      clearSamples=!slowFrame && (!stable || energy>=rumbleEnergy*.5**2) ? clearSamples+samples : 0
      if(clearSamples>=onsetSamples || riseSamples>=onsetSamples)rumble=0
    }
    if(!rumble){
      rumbleSamples=0
      riseSamples=0
    }
    // Confirm a short burst after rumble without delaying clean onset.
    detect.suspectedNoise=active && rumble>0
    return active
  }
  const detect=(bytes,protectedTurn=false)=>{
    let above=0,power=0,sum=0,lag1=0,lag2=0,one=0,two=0,variation=0,contrast=0,index=0
    for(const value of bytes){
      if((value&127)<85)above++
      const x=pcm[value]
      const slot=index%lagged.length
      if(index>=lagged.length){
        variation+=(x-.95*lagged[slot])**2
        contrast+=x*x
      }
      lagged[slot]=x
      index++
      sum+=x
      power+=x*x
      lag1+=x*one
      lag2+=x*two
      two=one
      one=x
    }
    // Low-frequency rumble changes little over one millisecond. Use this
    // only as a playback hint. It never overrides protected invalidation.
    // Check the centered energy too. A DC offset must not hide a rapid
    // change in the signal.
    const energy=power/bytes.length
    const variance=energy-(sum/bytes.length)**2
    const varyingSamples=bytes.length-lagged.length
    const slow=variation<variance*varyingSamples*1.5
    const slowFrame=bytes.length>=80 && slow && (variation<contrast*.3 ||
      (energy>150**2 && variation<varyingSamples*75**2))
    // Do not let adaptive filtering postpone invalidation of an approval.
    const loud=above>bytes.length/10
    if(protectedTurn && loud)return playbackHint(true,slowFrame,bytes.length,energy)
    if(bytes.length<80)return playbackHint(loud,slowFrame,bytes.length,energy)
    // Ignore low-level DC offsets when increasing sensitivity for quiet speech.
    if(energy<150**2 || (!loud && variance<115**2)){
      floor*=.75
      return playbackHint(false,slowFrame,bytes.length,energy)
    }
    const broadband=Math.max(Math.abs(lag1),Math.abs(lag2))<.31*power
    const previous=floor
    if(broadband || energy<floor){
      floor=floor===0?energy:.93*floor+.07*energy
    }
    const active=!(broadband && previous===0) && (
      energy>=Math.max(150**2,previous*1.48) || (!broadband && energy>previous*1.12)
    )
    return playbackHint(active,slowFrame,bytes.length,energy)
  }
  detect.suspectedNoise=false
  return detect
}
