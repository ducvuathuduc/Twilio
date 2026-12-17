// Local 8 kHz activity heuristic. It estimates stationary broadband energy only.
// It cannot identify the speaker or separate two voices on a single track.
const pcm=Int16Array.from({length:256},(_,value)=>{
  const b=(~value)&255
  const magnitude=((132+8*(b&15))<<((b>>4)&7))-132
  return b&128?-magnitude:magnitude
})

export function activityDetector(){
  let floor=0
  return (bytes,protectedTurn=false)=>{
    let above=0,power=0,sum=0,lag1=0,lag2=0,one=0,two=0
    for(const value of bytes){
      if((value&127)<85)above++
      const x=pcm[value]
      sum+=x
      power+=x*x
      lag1+=x*one
      lag2+=x*two
      two=one
      one=x
    }
    // Do not let adaptive filtering postpone invalidation of an approval.
    const loud=above>bytes.length/10
    if(protectedTurn && loud)return true
    if(bytes.length<80)return loud
    const mean=power/bytes.length
    // Ignore low-level DC offsets when increasing sensitivity for quiet speech.
    if(mean<150**2 || (!loud && mean-(sum/bytes.length)**2<115**2)){
      floor*=.75
      return false
    }
    const broadband=Math.max(Math.abs(lag1),Math.abs(lag2))<.31*power
    const previous=floor
    if(broadband || mean<floor){
      floor=floor===0?mean:.93*floor+.07*mean
    }
    if(broadband && previous===0)return false
    return mean>=Math.max(150**2,previous*1.48) || (!broadband && mean>previous*1.12)
  }
}
