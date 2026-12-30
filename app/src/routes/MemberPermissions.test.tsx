// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,render,screen,waitFor,within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {defaultMemberPermissions} from '../../../platform/memberPermissions'

const api=vi.hoisted(()=>({getMemberPermissions:vi.fn(),saveMemberPermissions:vi.fn()}))
vi.mock('../api',()=>api)
import MemberPermissionsEditor from './MemberPermissions'

afterEach(()=>cleanup())

it('saves scoped profile permissions and keeps team and directory access separate',async()=>{
  const user=userEvent.setup()
  const permissions=defaultMemberPermissions()
  const reply={
    available:true,permissions,ownUnitId:'unit-a',directoryAvailable:true,
    scopes:{companies:[{id:'north',name:'North'}],teams:[{id:'team-a',name:'Team A'}],units:[{id:'unit-b',name:'Unit B'}]},
  }
  api.getMemberPermissions.mockResolvedValue(reply)
  const revised={...permissions,createTeamCompanyIds:['north'],directoryUnitIds:['unit-b'],blockedScorecardTeamIds:['team-a']}
  api.saveMemberPermissions.mockResolvedValue({...reply,permissions:{...revised,rev:1}})
  render(<MemberPermissionsEditor personId="staff" teamIds={['team-a']}/>)
  const save=await screen.findByRole<HTMLButtonElement>('button',{name:'Save permissions'})
  expect(save.disabled).toBe(true)
  await user.click(screen.getByText('Create teams in these companies (0)'))
  const createTeams=screen.getByRole('group',{name:'Create teams in these companies'})
  await user.click(within(createTeams).getByRole('checkbox',{name:'North'}))
  await user.click(screen.getByText('View people in these other units (0)'))
  await user.click(screen.getByRole('checkbox',{name:'Unit B'}))
  await user.click(screen.getByText('Create Scorecard items on these teams (1)'))
  const scorecard=screen.getByRole('group',{name:'Create Scorecard items on these teams'})
  await user.click(within(scorecard).getByRole('checkbox',{name:'Team A'}))
  await user.click(save)
  await waitFor(()=>expect(api.saveMemberPermissions).toHaveBeenCalledWith('staff',revised))
  expect(await screen.findByText('Permissions saved.')).toBeTruthy()
})
