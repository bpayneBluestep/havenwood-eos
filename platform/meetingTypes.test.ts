import {describe,it,expect} from 'vitest'
import {defaultMeetingTypes,validateMeetingTypes,withSharedL10,changedSharedL10,withSharedTemplates,changedSharedTemplates,copyMeetingTemplate} from './meetingTypes'
import {resolveTeamSessions,defaultLiveSections,validateLiveRating,uniqueLiveParticipants} from './liveSessionModel'
import type {LiveSession} from './liveSessionModel'
const session=(id:string,startedAt:number,extra:Partial<LiveSession>={}):LiveSession=>({id,startedAt,title:'Example',companyId:'team',meetingId:'',date:'2026-11-12',hostId:'host',hostName:'Host',status:'running',activeIndex:0,activeStartedAt:startedAt,endedAt:null,sections:defaultLiveSections(),rev:1,...extra})
describe('meeting type validation',()=>{
 it('keeps L10 team and one-on-one private defaults with fresh snapshots',()=>{const types=validateMeetingTypes(defaultMeetingTypes());expect(types[0].scope).toBe('team');expect(types[0].sections.reduce((n,s)=>n+s.minutes,0)).toBe(90);expect(types[1].scope).toBe('private');types[0].sections[0].label='Edited';expect(defaultMeetingTypes()[0].sections[0].label).toBe('Segue')})
 it('accepts a Rocks section without changing the default agenda',()=>{const types=defaultMeetingTypes();types[0].sections.splice(4,0,{id:'rock-review',kind:'rocks',label:'Rocks',minutes:5,spentMs:0});expect(validateMeetingTypes(types)[0].sections[4].kind).toBe('rocks');expect(defaultMeetingTypes()[0].sections).toHaveLength(6)})
 it('rejects duplicate IDs, names and sections',()=>{const types=defaultMeetingTypes();expect(()=>validateMeetingTypes([types[0],types[0]])).toThrow();types[1].name=types[0].name;expect(()=>validateMeetingTypes(types)).toThrow();const repeated=defaultMeetingTypes();repeated[0].sections[1].id=repeated[0].sections[0].id;expect(()=>validateMeetingTypes(repeated)).toThrow()})
 it.each([0,-1,1.2,241])('rejects invalid section duration %s',minutes=>{const types=defaultMeetingTypes();types[0].sections[0].minutes=minutes;expect(()=>validateMeetingTypes(types)).toThrow('whole number')})
 it('requires the rating section to be last and preserves private scope',()=>{const types=defaultMeetingTypes();types[0].sections.reverse();expect(()=>validateMeetingTypes(types)).toThrow('Conclusion');const wrong=defaultMeetingTypes();wrong[1].scope='team';expect(()=>validateMeetingTypes(wrong)).toThrow('private')})
 it('allows renamed conclusion sections to receive participant ratings',()=>{const sections=defaultMeetingTypes()[1].sections;const current=session('s',1000,{meetingId:'private',meetingTypeId:'one-on-one',sections,activeIndex:sections.findIndex(section=>section.kind==='conclude')});const choices={timeliness:2,personalFocus:1,teamHealth:2,feeling:2};expect(validateLiveRating(current,'host',uniqueLiveParticipants(current,[]),undefined,choices)).toEqual({rating:7,oneOnOneRatingChoices:choices})})
})
describe('one effective live meeting per team',()=>{
 it('keeps the newest legacy session and freezes earlier duplicate views without changing records',()=>{const old=session('old',1000),latest=session('latest',3000);const result=resolveTeamSessions([old,latest]);expect(result.filter(row=>row.status!=='ended').map(row=>row.id)).toEqual(['latest']);expect(result[0].sections[0].spentMs).toBe(2000);expect(result[0].supersededBy).toBe('latest');expect(old.status).toBe('running');expect(old.sections[0].spentMs).toBe(0)})
 it('resolves simultaneous starts independently of input ordering',()=>{const a=session('a',1000,{previousSessionId:''}),b=session('b',1000,{previousSessionId:''});for(const order of [[a,b],[b,a]]){const resolved=resolveTeamSessions(order);expect(resolved.filter(row=>row.status!=='ended').map(row=>row.id)).toEqual(['a']);expect(resolved.find(row=>row.id==='b')?.supersededBy).toBe('a')}})
 it('does not revive a losing concurrent start after the winner ends',()=>{const a=session('a',1000,{previousSessionId:'',status:'ended',endedAt:5000}),b=session('b',1001,{previousSessionId:''});expect(resolveTeamSessions([a,b]).filter(row=>row.status!=='ended')).toHaveLength(0)})
 it('allows the next generation after a completed meeting while retaining recap history',()=>{const old=session('old',1000,{previousSessionId:'',status:'ended',endedAt:5000}),next=session('next',6000,{previousSessionId:'old'});expect(resolveTeamSessions([old,next]).filter(row=>row.status!=='ended').map(row=>row.id)).toEqual(['next'])})
 it('treats paused meetings as occupying the live slot',()=>{const paused=session('a',1000,{status:'paused',activeStartedAt:null,previousSessionId:''}),race=session('b',1001,{previousSessionId:''});expect(resolveTeamSessions([paused,race]).filter(row=>row.status!=='ended').map(row=>row.id)).toEqual(['a'])})
})

describe('shared L10 format',()=>{
 it('overrides only L10 for all teams and future default catalogs',()=>{const global=defaultMeetingTypes()[0];global.sections[0].label='Shared check-in';const custom=defaultMeetingTypes();custom[1].name='Team private type';for(const catalog of [{rev:4,types:custom},{rev:0,types:defaultMeetingTypes()}]){const result=withSharedL10(catalog,{rev:2,type:global});expect(result.types[0].sections[0].label).toBe('Shared check-in');expect(result.types[1].name).toBe(catalog.types[1].name);expect(result.l10Rev).toBe(2);expect(result.rev).toBe(catalog.rev)}})
 it('does not publish global changes for unrelated type edits',()=>{const current=withSharedL10({rev:1,types:defaultMeetingTypes()},null);const input=structuredClone(current);input.types[1].sections[0].label='Local check-in';expect(changedSharedL10(current,input)).toBeNull()})
 it('detects L10 edits and rejects stale shared revisions from another team',()=>{const current=withSharedL10({rev:1,types:defaultMeetingTypes()},{rev:3,type:defaultMeetingTypes()[0]});const input=structuredClone(current);input.types[0].sections[0].minutes=7;expect(changedSharedL10(current,input)?.sections[0].minutes).toBe(7);input.l10Rev=2;expect(()=>changedSharedL10(current,input)).toThrow('Reload')})
 it('does not alter a meeting agenda snapshot when the shared template changes',()=>{const initial=withSharedL10({rev:0,types:defaultMeetingTypes()},null);const snapshot=structuredClone(initial.types[0].sections);const next=structuredClone(initial.types[0]);next.sections[0].minutes=10;withSharedL10(initial,{rev:1,type:next});expect(snapshot[0].minutes).toBe(5)})
})

describe('reusable meeting templates',()=>{
 it('copies agendas without changing their source or meeting snapshots',()=>{const source=defaultMeetingTypes()[0],copy=copyMeetingTemplate(source,[source],'template_copy');expect(copy.shared).toBe(true);expect(copy.name).toBe('Tactical copy');copy.sections[0].label='My check-in';expect(source.sections[0].label).toBe('Segue');expect(validateMeetingTypes([...defaultMeetingTypes(),copy])[2].shared).toBe(true)})
 it('provides unique names for repeated copies and bounds long names',()=>{const source=defaultMeetingTypes()[0];const first=copyMeetingTemplate(source,[source],'copy1');expect(copyMeetingTemplate(source,[source,first],'copy2').name).toBe('Tactical copy 2');expect(copyMeetingTemplate({...source,name:'x'.repeat(80)},[],'long').name.length).toBeLessThanOrEqual(80)})
 it('adds library templates to every team and removes them without reviving local copies',()=>{const template=copyMeetingTemplate(undefined,[],'shared');const local={rev:3,types:[...defaultMeetingTypes(),template]};const merged=withSharedTemplates(local,{rev:5,types:[template]});expect(merged.types.filter(type=>type.id==='shared')).toHaveLength(1);expect(merged.templateRev).toBe(5);expect(withSharedTemplates(merged,{rev:6,types:[]}).types.some(type=>type.id==='shared')).toBe(false);expect(withSharedTemplates({rev:0,types:defaultMeetingTypes()},{rev:5,types:[template]}).types[2].id).toBe('shared')})
 it('rejects stale template edits and detects removals',()=>{const template=copyMeetingTemplate(undefined,[],'shared'),current=withSharedTemplates({rev:0,types:defaultMeetingTypes()},{rev:3,types:[template]});expect(()=>changedSharedTemplates(current,{...current,templateRev:2})).toThrow('Reload');expect(changedSharedTemplates(current,current)).toBeNull();expect(changedSharedTemplates(current,{...current,types:current.types.filter(type=>!type.shared)})).toEqual([])})
 it('keeps built-in templates under their existing sharing rules',()=>{const types=defaultMeetingTypes();types[0].shared=true;expect(()=>validateMeetingTypes(types)).toThrow('built-in')})
})


describe('Vision & Plan meeting content',()=>{
 it('accepts an explicit plan review section without changing built-in defaults',()=>{
  const before=JSON.stringify(defaultMeetingTypes()),types=defaultMeetingTypes();
  types[0].sections.splice(1,0,{id:'plan-review',kind:'vision',label:'Vision & Plan',minutes:10,spentMs:0,prompt:''});
  expect(validateMeetingTypes(types)[0].sections[1].kind).toBe('vision');
  expect(JSON.stringify(defaultMeetingTypes())).toBe(before);
  expect(defaultMeetingTypes()[0].sections.some(section=>section.kind==='vision')).toBe(false);
 });
 it('retains plan review when copying a saved template and leaves its snapshot unchanged',()=>{
  const source=defaultMeetingTypes()[0];source.sections.splice(1,0,{id:'plan',kind:'vision',label:'Vision & Plan',minutes:10,spentMs:0,prompt:''});
  const snapshot=structuredClone(source.sections),copy=copyMeetingTemplate(source,[source],'plan_copy');
  expect(copy.sections[1].kind).toBe('vision');copy.sections[1].minutes=20;
  expect(snapshot[1].minutes).toBe(10);expect(source.sections[1].minutes).toBe(10);
 });
});

it('shows Tactical for a saved legacy built-in template without changing its ID or agenda',()=>{const types=defaultMeetingTypes();types[0].name='L10';const result=withSharedL10({rev:2,types});expect(result.types[0].name).toBe('Tactical');expect(result.types[0].id).toBe('l10');expect(result.types[0].sections).toEqual(types[0].sections)})
