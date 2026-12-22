import {createContext,useContext} from 'react'

type LiveSectionContextValue={section:string;preloadInactive:boolean}

const LiveSectionContext=createContext<LiveSectionContextValue|null>(null)

export function useLiveSectionActive(section:string):boolean{
 const context=useContext(LiveSectionContext)
 return context===null||context.section===section
}

export function useLiveSectionContext(){return useContext(LiveSectionContext)}
export function useLiveSectionPreload(){return useContext(LiveSectionContext)?.preloadInactive||false}

export function isHeadlinesSection(kind: string | undefined, label: string) {
 return kind?.toLowerCase() === 'headlines' || label.toLowerCase().includes('headline')
}

export default LiveSectionContext
