import {useCallback,useEffect,useState} from 'react'
import type {MeetingCheckIn} from '../api'
import {Empty,Loading,PersonName,fmtDate} from '../lib/ui'
import {latestTeamHeadHeartHands} from './latestTeamCheckIns'

function ratingTone(value:number|null):string{return value===null?'empty':value<=2?'low':value===3?'middle':'high'}

export default function TeamHeadHeartHands({companyId}:{companyId:string}){
  const [rows,setRows]=useState<MeetingCheckIn[]|null>(null)
  const [error,setError]=useState('')
  const load=useCallback(async()=>{
    setError('')
    try{setRows(await latestTeamHeadHeartHands(companyId))}
    catch(err){setRows([]);setError(err instanceof Error?err.message:'Could not load Head, Heart and Hands.')}
  },[companyId])
  useEffect(()=>{setRows(null);void load()},[load])
  return <section className="card permanent-headlines team-hhh" aria-label="Head, Heart and Hands">
    <div className="card__head headline-ribbon"><h2>Head, Heart and Hands</h2></div>
    <p className="muted">Latest private 1:1 check-in for each person on this team. These entries are read-only here.</p>
    {error&&<p className="overdue" role="alert">{error}</p>}
    {!rows?<Loading what="Loading Head, Heart and Hands"/>:rows.length?<div className="team-hhh__rows">{rows.map(row=><article className="meeting-checkin__person" key={row.ownerId}>
      <div className="meeting-checkin__history-head"><strong><PersonName name={row.ownerName} id={row.ownerId}/></strong><span className="muted">{fmtDate(row.occurrenceDate)}</span></div>
      <div className="meeting-checkin__badges">{(['head','heart','hands'] as const).map(key=><span className={`meeting-checkin__badge meeting-checkin__badge--${ratingTone(row[key])}`} key={key}>{key==='head'?'Head':key==='heart'?'Heart':'Hands'}: {row[key]??'—'}</span>)}</div>
      {row.note&&<p>{row.note}</p>}
    </article>)}</div>:<Empty title="No Head, Heart and Hands yet">Private 1:1 check-ins for this team will show here.</Empty>}
  </section>
}
