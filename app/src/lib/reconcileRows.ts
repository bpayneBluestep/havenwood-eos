/** Reuse row objects when a poll returns unchanged records. */
export function reconcileRows<T extends {id:string}>(previous:T[]|null,incoming:T[]):T[]{
 if(!previous||previous.length!==incoming.length)return incoming
 const oldById=new Map(previous.map(row=>[row.id,row]))
 let changed=previous.length!==incoming.length
 const next=incoming.map(row=>{
  const old=oldById.get(row.id)
  if(old&&JSON.stringify(old)===JSON.stringify(row))return old
  changed=true
  return row
 })
 if(!changed&&next.every((row,index)=>row===previous[index]))return previous
 return next
}

/** Reuse both a collection and its rows when an aggregate poll has no changes. */
export function reconcileRowsSnapshot<T extends {rows:{id:string}[]}>(previous:T|null,incoming:T):T{
 const rows=reconcileRows(previous?.rows??null,incoming.rows)
 if(previous&&rows===previous.rows){
  const {rows:_oldRows,...oldRest}=previous
  const {rows:_newRows,...newRest}=incoming
  if(JSON.stringify(oldRest)===JSON.stringify(newRest))return previous
 }
 return rows===incoming.rows?incoming:{...incoming,rows}
}
