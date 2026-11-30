// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest'
import {cleanup,render,screen,waitFor} from '@testing-library/react'
import {defaultMeetingTypes} from '../../../platform/meetingTypes'
const api=vi.hoisted(()=>({organizationMeetingTemplates:vi.fn(),saveOrganizationMeetingTemplates:vi.fn()}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),...api}))
import MeetingTypesAdmin from './MeetingTypesAdmin'
afterEach(cleanup)
it('offers Vision & Plan as a content choice and keeps templates separate from assignments',async()=>{
 const types=defaultMeetingTypes();api.organizationMeetingTemplates.mockResolvedValue({rev:1,templateRev:2,types,defaults:{rev:1,templateByType:{l10:'l10','one-on-one':'one-on-one'}}});api.saveOrganizationMeetingTemplates.mockImplementation(async(value:any)=>({...value,rev:value.rev+1,templateRev:value.templateRev+1}))
 render(<MeetingTypesAdmin/>);
 const select=await screen.findByLabelText('Section 1 content') as HTMLSelectElement
 expect([...select.options].find(option=>option.value==='vision')?.textContent).toBe('Vision & Plan')
 expect(select.value).toBe('segue')
 expect(screen.getByRole('heading',{name:'Edit templates'})).toBeTruthy()
 expect(screen.getByRole('heading',{name:'Assign templates'})).toBeTruthy()
 expect(screen.getByRole('table',{name:'Template assignments'})).toBeTruthy()
 await waitFor(()=>expect(api.organizationMeetingTemplates).toHaveBeenCalledTimes(1))
})
