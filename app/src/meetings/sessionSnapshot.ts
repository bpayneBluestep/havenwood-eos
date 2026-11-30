import type {LiveSessionView} from '../../../platform/liveSessionModel'

/** Keep stable references when the polling endpoint returns an unchanged meeting. */
export function reconcileSessions(previous:LiveSessionView[],incoming:LiveSessionView[]):LiveSessionView[]{
 if(previous.length!==incoming.length)return incoming
 let changed=false
 const next=incoming.map((session,index)=>{
  const old=previous[index]
  if(old&&old.id===session.id&&sameSessionContent(old,session))return old
  changed=true
  return session
 })
 return changed?next:previous
}

function sameSessionContent(a:LiveSessionView,b:LiveSessionView):boolean{
 // serverNow is a response-level clock sample, not session state.
 const {serverNow:_a,...left}=a
 const {serverNow:_b,...right}=b
 return JSON.stringify(left)===JSON.stringify(right)
}
